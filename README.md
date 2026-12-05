# Pokoin

Pokoin e un wallet Flutter con backend blockchain node su Firebase Functions + Firestore.

## Stack

- **Client**: Flutter (iOS / Android / Web)
- **Node API**: Firebase Functions v2 (Node 20, TypeScript)
- **Persistence**: Cloud Firestore
- **Deploy target**: nessun progetto predefinito (vedi la sezione [Firebase](#firebase))

## Cosa e stato implementato

- UI wallet moderna in Flutter (`lib/main.dart`)
- Primo node API deployabile (`functions/src/index.ts`)
- Blockchain persistente con:
  - genesis iniziale
  - mempool
  - validazione transazioni con firma `ed25519`
  - mining manuale con reward + fee
  - ledger account-based con nonce anti-replay
- Le Firestore rules vivono nel repository cardvault (vedi la sezione [Firebase](#firebase))

## Avvio app Flutter

```bash
flutter pub get
flutter run -d chrome
```

## Firebase

This repository has no default Firebase project and no Firestore rules.
The Firestore rules for the Pokoin project live in the cardvault repository
(`pokemon_card_vault/firestore.rules`) and are deployed only from there.
Deploying the functions from here needs an explicit `--project`; nothing here is deployed today.

## Setup first node su Firebase

### 1) Seleziona il progetto Firebase

Questo repo non ha un progetto Firebase predefinito: passa sempre il project ID con
`--project <project-id>` a ogni comando `firebase`.

### 2) Configura env del node

```bash
cp functions/.env.example functions/.env
```

Imposta almeno `POKOIN_ADMIN_TOKEN` con un valore lungo e casuale.

### 3) Installa e builda Functions

```bash
cd functions
npm install
npm run build
```

### 4) Deploy

```bash
cd ..
firebase deploy --only functions --project <project-id>
```

Oggi nulla di questo repo viene deployato.

## API del node

Base URL dopo deploy:

`https://europe-west1-<project-id>.cloudfunctions.net/nodeApi`

Endpoint:

- `GET /health`
- `GET /v1/chain/head`
- `GET /v1/chain/blocks?limit=20&fromHeight=0`
- `GET /v1/accounts/:address/balance`
- `GET /v1/mempool`
- `POST /v1/transactions`
- `POST /v1/mine` (richiede header `x-node-token: <POKOIN_ADMIN_TOKEN>`)

### Esempio submit transaction

```json
{
  "from": "pk_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "to": "pk_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "amount": 25,
  "fee": 1,
  "nonce": 1,
  "timestamp": 1760000000000,
  "publicKey": "<64 hex chars>",
  "signature": "<128 hex chars>"
}
```

## Nota produzione

Questa e una base robusta per il primo nodo, ma per produzione completa servono ancora:

- multi-node consensus reale (BFT/PoS), non solo single writer
- chiavi wallet in secure enclave / HSM
- auth utente + rate limiting + WAF
- monitoraggio, alerting, disaster recovery
- audit sicurezza e test di carico
