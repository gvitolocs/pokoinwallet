import { createHash } from "crypto";
import * as admin from "firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import express, { Request, Response } from "express";
import { onRequest } from "firebase-functions/v2/https";
import nacl from "tweetnacl";

if (admin.apps.length === 0) {
  admin.initializeApp();
}

const db = admin.firestore();
const app = express();
app.use(express.json({ limit: "1mb" }));

const CHAIN_META_DOC = db.collection("chain").doc("meta");
const GENESIS_BLOCK_DOC = db.collection("blocks").doc("genesis");
const MAX_TX_PER_BLOCK = 200;
const NODE_ID = process.env.POKOIN_NODE_ID ?? "node-eu-1";
const REWARD_ADDRESS = process.env.POKOIN_REWARD_ADDRESS ?? "pokoin-node-treasury";
const BLOCK_REWARD = toInt(process.env.POKOIN_BLOCK_REWARD, 10);
const GENESIS_SUPPLY = toInt(process.env.POKOIN_GENESIS_SUPPLY, 100000000);
const ADMIN_TOKEN = process.env.POKOIN_ADMIN_TOKEN ?? "";

type ChainMeta = {
  height: number;
  headHash: string;
  updatedAt: FirebaseFirestore.FieldValue;
};

type BlockBody = {
  height: number;
  hash: string;
  prevHash: string;
  proposer: string;
  timestamp: number;
  transactions: ChainTransaction[];
};

type ChainTransaction = {
  id: string;
  from: string;
  to: string;
  amount: number;
  fee: number;
  nonce: number;
  timestamp: number;
  publicKey: string;
  signature: string;
};

type AccountState = {
  balance: number;
  nonce: number;
  updatedAt: FirebaseFirestore.FieldValue;
};

type SubmitTxInput = {
  from: string;
  to: string;
  amount: number;
  fee: number;
  nonce: number;
  timestamp: number;
  publicKey: string;
  signature: string;
};

let genesisReady: Promise<void> | null = null;

function toInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function canonicalTxPayload(tx: Omit<ChainTransaction, "id" | "signature">): string {
  return [
    tx.from,
    tx.to,
    tx.amount,
    tx.fee,
    tx.nonce,
    tx.timestamp,
    tx.publicKey,
  ].join("|");
}

function blockHashInput(block: Omit<BlockBody, "hash">): string {
  const txHashes = block.transactions.map((tx) => tx.id).join(",");
  return `${block.height}|${block.prevHash}|${block.proposer}|${block.timestamp}|${txHashes}`;
}

function normalizeTx(input: SubmitTxInput): ChainTransaction {
  const tx: ChainTransaction = {
    from: input.from.trim(),
    to: input.to.trim(),
    amount: Number(input.amount),
    fee: Number(input.fee),
    nonce: Number(input.nonce),
    timestamp: Number(input.timestamp),
    publicKey: input.publicKey.trim(),
    signature: input.signature.trim(),
    id: "",
  };

  if (!/^[a-z0-9\-]{3,80}$/.test(tx.from)) {
    throw new Error("Invalid sender address format");
  }
  if (!/^[a-z0-9\-]{3,80}$/.test(tx.to)) {
    throw new Error("Invalid receiver address format");
  }
  if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) {
    throw new Error("Amount must be a positive integer");
  }
  if (!Number.isSafeInteger(tx.fee) || tx.fee < 0) {
    throw new Error("Fee must be a non-negative integer");
  }
  if (!Number.isSafeInteger(tx.nonce) || tx.nonce <= 0) {
    throw new Error("Nonce must be a positive integer");
  }
  if (!Number.isSafeInteger(tx.timestamp) || tx.timestamp <= 0) {
    throw new Error("Timestamp must be a valid unix epoch in ms");
  }

  const clockDeltaMs = Math.abs(Date.now() - tx.timestamp);
  if (clockDeltaMs > 10 * 60 * 1000) {
    throw new Error("Timestamp drift too large");
  }
  if (!/^[0-9a-f]{64}$/i.test(tx.publicKey)) {
    throw new Error("Public key must be 32-byte hex (ed25519)");
  }
  if (!/^[0-9a-f]{128}$/i.test(tx.signature)) {
    throw new Error("Signature must be 64-byte hex (ed25519)");
  }

  const derivedAddress = `pk_${sha256Hex(tx.publicKey).slice(0, 40)}`;
  if (derivedAddress !== tx.from) {
    throw new Error("Sender does not match public key");
  }

  const verifyPayload = canonicalTxPayload({
    from: tx.from,
    to: tx.to,
    amount: tx.amount,
    fee: tx.fee,
    nonce: tx.nonce,
    timestamp: tx.timestamp,
    publicKey: tx.publicKey,
  });
  const verified = nacl.sign.detached.verify(
    Buffer.from(verifyPayload),
    Buffer.from(tx.signature, "hex"),
    Buffer.from(tx.publicKey, "hex"),
  );
  if (!verified) {
    throw new Error("Invalid transaction signature");
  }

  tx.id = sha256Hex(`${verifyPayload}|${tx.signature}`);
  return tx;
}

async function ensureGenesis(): Promise<void> {
  if (genesisReady) {
    return genesisReady;
  }
  genesisReady = (async () => {
    const metaSnap = await CHAIN_META_DOC.get();
    if (metaSnap.exists) {
      return;
    }

    const genesisBlockWithoutHash = {
      height: 0,
      prevHash: "0".repeat(64),
      proposer: "genesis",
      timestamp: 1,
      transactions: [] as ChainTransaction[],
    };

    const genesisBlock: BlockBody = {
      ...genesisBlockWithoutHash,
      hash: sha256Hex(blockHashInput(genesisBlockWithoutHash)),
    };

    const batch = db.batch();
    batch.set(GENESIS_BLOCK_DOC, genesisBlock, { merge: true });
    batch.set(CHAIN_META_DOC, {
      height: 0,
      headHash: genesisBlock.hash,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.set(db.collection("accounts").doc(REWARD_ADDRESS), {
      balance: GENESIS_SUPPLY,
      nonce: 0,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await batch.commit();
  })();

  return genesisReady;
}

function safe(
  handler: (req: Request, res: Response) => Promise<void | Response>,
): (req: Request, res: Response) => void {
  return (req: Request, res: Response) => {
    void handler(req, res).catch((error: unknown) => {
      console.error("Unhandled API error", error);
      if (!res.headersSent) {
        res.status(500).json({
          error: error instanceof Error ? error.message : "Internal server error",
        });
      }
    });
  };
}

function assertAdmin(req: Request): void {
  if (!ADMIN_TOKEN) {
    throw new Error("POKOIN_ADMIN_TOKEN is missing");
  }
  if (req.header("x-node-token") !== ADMIN_TOKEN) {
    throw new Error("Unauthorized");
  }
}

async function getAccountBalance(address: string): Promise<number> {
  const snap = await db.collection("accounts").doc(address).get();
  if (!snap.exists) {
    return 0;
  }
  return Number(snap.data()?.balance ?? 0);
}

app.get("/health", safe(async (_req: Request, res: Response) => {
  await ensureGenesis();
  const meta = await CHAIN_META_DOC.get();
  res.json({
    ok: true,
    nodeId: NODE_ID,
    head: meta.data() ?? null,
  });
}));

app.get("/v1/chain/head", safe(async (_req: Request, res: Response) => {
  await ensureGenesis();
  const metaSnap = await CHAIN_META_DOC.get();
  const meta = metaSnap.data();
  if (!meta) {
    return res.status(500).json({ error: "Chain metadata missing" });
  }
  const blockSnap = await db.collection("blocks").doc(String(meta.headHash)).get();
  return res.json({
    head: blockSnap.data() ?? null,
    height: meta.height,
  });
}));

app.get("/v1/chain/blocks", safe(async (req: Request, res: Response) => {
  await ensureGenesis();
  const limit = Math.min(Number.parseInt(String(req.query.limit ?? "20"), 10) || 20, 200);
  const startHeight = Number.parseInt(String(req.query.fromHeight ?? "0"), 10) || 0;
  const snap = await db.collection("blocks")
    .where("height", ">=", startHeight)
    .orderBy("height", "asc")
    .limit(limit)
    .get();
  return res.json({
    count: snap.size,
    blocks: snap.docs.map((doc) => doc.data()),
  });
}));

app.get("/v1/accounts/:address/balance", safe(async (req: Request, res: Response) => {
  await ensureGenesis();
  const address = String(req.params.address ?? "").trim();
  if (!address) {
    return res.status(400).json({ error: "Missing address" });
  }
  const balance = await getAccountBalance(address);
  return res.json({ address, balance });
}));

app.post("/v1/transactions", safe(async (req: Request, res: Response) => {
  try {
    await ensureGenesis();
    const tx = normalizeTx(req.body as SubmitTxInput);
    const txRef = db.collection("mempool").doc(tx.id);
    const accountRef = db.collection("accounts").doc(tx.from);

    await db.runTransaction(async (trx) => {
      const [existingTxSnap, accountSnap] = await Promise.all([
        trx.get(txRef),
        trx.get(accountRef),
      ]);

      if (existingTxSnap.exists) {
        throw new Error("Transaction already in mempool");
      }

      const existingNonceTxQuery = await trx.get(
        db.collection("mempool")
          .where("from", "==", tx.from)
          .where("nonce", "==", tx.nonce)
          .limit(1),
      );
      if (!existingNonceTxQuery.empty) {
        throw new Error("Nonce already pending in mempool");
      }

      const account = accountSnap.data() as { balance?: number; nonce?: number } | undefined;
      const balance = Number(account?.balance ?? 0);
      const nonce = Number(account?.nonce ?? 0);

      if (tx.nonce !== nonce + 1) {
        throw new Error(`Invalid nonce. Expected ${nonce + 1}`);
      }
      if (balance < tx.amount + tx.fee) {
        throw new Error("Insufficient funds");
      }

      trx.create(txRef, {
        ...tx,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return res.status(201).json({ accepted: true, txId: tx.id });
  } catch (error) {
    return res.status(400).json({
      accepted: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}));

app.post("/v1/mine", safe(async (req: Request, res: Response) => {
  try {
    assertAdmin(req);
    await ensureGenesis();

    const mempoolSnap = await db.collection("mempool")
      .orderBy("timestamp", "asc")
      .orderBy("id", "asc")
      .limit(MAX_TX_PER_BLOCK)
      .get();

    if (mempoolSnap.empty) {
      return res.status(200).json({
        mined: false,
        reason: "No pending transactions",
      });
    }

    const mined = await db.runTransaction(async (trx) => {
      const metaSnap = await trx.get(CHAIN_META_DOC);
      const meta = metaSnap.data() as { height: number; headHash: string } | undefined;
      if (!meta) {
        throw new Error("Chain metadata missing");
      }

      const accountRefs = new Map<string, FirebaseFirestore.DocumentReference>();
      const accountCache = new Map<string, { balance: number; nonce: number }>();

      const loadAccount = async (address: string): Promise<{ balance: number; nonce: number }> => {
        if (accountCache.has(address)) {
          return accountCache.get(address)!;
        }
        const ref = db.collection("accounts").doc(address);
        accountRefs.set(address, ref);
        const snap = await trx.get(ref);
        const state = {
          balance: Number(snap.data()?.balance ?? 0),
          nonce: Number(snap.data()?.nonce ?? 0),
        };
        accountCache.set(address, state);
        return state;
      };

      const accepted: ChainTransaction[] = [];
      let feePool = 0;

      for (const doc of mempoolSnap.docs) {
        const tx = doc.data() as ChainTransaction;
        const from = await loadAccount(tx.from);
        const to = await loadAccount(tx.to);
        if (tx.nonce !== from.nonce + 1) {
          continue;
        }
        if (from.balance < tx.amount + tx.fee) {
          continue;
        }

        from.balance -= tx.amount + tx.fee;
        from.nonce += 1;
        to.balance += tx.amount;
        feePool += tx.fee;
        accepted.push(tx);
      }

      if (accepted.length === 0) {
        return null;
      }

      const rewardAccount = await loadAccount(REWARD_ADDRESS);
      rewardAccount.balance += BLOCK_REWARD + feePool;

      const blockWithoutHash = {
        height: meta.height + 1,
        prevHash: meta.headHash,
        proposer: NODE_ID,
        timestamp: Date.now(),
        transactions: accepted,
      };
      const block: BlockBody = {
        ...blockWithoutHash,
        hash: sha256Hex(blockHashInput(blockWithoutHash)),
      };

      const blockRef = db.collection("blocks").doc(block.hash);
      trx.create(blockRef, block);

      trx.update(CHAIN_META_DOC, {
        height: block.height,
        headHash: block.hash,
        updatedAt: FieldValue.serverTimestamp(),
      });

      for (const [address, state] of accountCache.entries()) {
        const ref = accountRefs.get(address)!;
        trx.set(ref, {
          balance: state.balance,
          nonce: state.nonce,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }

      for (const tx of accepted) {
        trx.delete(db.collection("mempool").doc(tx.id));
        trx.set(db.collection("transactions").doc(tx.id), {
          ...tx,
          blockHash: block.hash,
          blockHeight: block.height,
          status: "confirmed",
          confirmedAt: FieldValue.serverTimestamp(),
        });
      }

      return {
        blockHash: block.hash,
        height: block.height,
        acceptedTx: accepted.length,
      };
    });

    if (!mined) {
      return res.status(200).json({
        mined: false,
        reason: "No valid transactions at mining time",
      });
    }

    return res.status(201).json({
      mined: true,
      ...mined,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message === "Unauthorized" ? 401 : 400;
    return res.status(status).json({
      mined: false,
      error: message,
    });
  }
}));

app.get("/v1/mempool", safe(async (_req: Request, res: Response) => {
  await ensureGenesis();
  const snap = await db.collection("mempool")
    .orderBy("timestamp", "asc")
    .orderBy("id", "asc")
    .limit(250)
    .get();
  res.json({
    count: snap.size,
    transactions: snap.docs.map((doc) => doc.data()),
  });
}));

export const nodeApi = onRequest({
  region: "europe-west1",
  timeoutSeconds: 60,
  memory: "512MiB",
  maxInstances: 1,
}, app);
