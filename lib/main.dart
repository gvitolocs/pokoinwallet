import 'package:flutter/material.dart';

void main() {
  runApp(const PokoinApp());
}

class PokoinApp extends StatelessWidget {
  const PokoinApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Pokoin Wallet',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF0B0D12),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF7A7DFF),
          secondary: Color(0xFF43E6B0),
          surface: Color(0xFF151A24),
        ),
        useMaterial3: true,
      ),
      home: const WalletHomePage(),
    );
  }
}

class WalletHomePage extends StatefulWidget {
  const WalletHomePage({super.key});

  @override
  State<WalletHomePage> createState() => _WalletHomePageState();
}

class _WalletHomePageState extends State<WalletHomePage> {
  final TextEditingController _toController = TextEditingController();
  final TextEditingController _amountController = TextEditingController();

  double _balance = 1250;
  final List<WalletTx> _transactions = <WalletTx>[
    WalletTx(
      label: 'Top up iniziale',
      amount: 1000,
      direction: TxDirection.inbound,
      at: DateTime.now().subtract(const Duration(days: 1)),
    ),
    WalletTx(
      label: 'Pagamento test',
      amount: 120,
      direction: TxDirection.outbound,
      at: DateTime.now().subtract(const Duration(hours: 8)),
    ),
    WalletTx(
      label: 'Rimborso',
      amount: 370,
      direction: TxDirection.inbound,
      at: DateTime.now().subtract(const Duration(hours: 2)),
    ),
  ];

  @override
  void dispose() {
    _toController.dispose();
    _amountController.dispose();
    super.dispose();
  }

  void _sendMoney() {
    final String to = _toController.text.trim();
    final double? amount = double.tryParse(_amountController.text.trim());
    if (to.isEmpty || amount == null || amount <= 0 || amount > _balance) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Dati non validi o saldo insufficiente')),
      );
      return;
    }

    setState(() {
      _balance -= amount;
      _transactions.insert(
        0,
        WalletTx(
          label: 'Invio a $to',
          amount: amount,
          direction: TxDirection.outbound,
          at: DateTime.now(),
        ),
      );
    });

    _toController.clear();
    _amountController.clear();
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Invio eseguito (demo)')));
  }

  void _receiveDemo() {
    const double amount = 50;
    setState(() {
      _balance += amount;
      _transactions.insert(
        0,
        WalletTx(
          label: 'Ricezione demo',
          amount: amount,
          direction: TxDirection.inbound,
          at: DateTime.now(),
        ),
      );
    });
  }

  Future<void> _openSendSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF151A24),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (BuildContext context) {
        return Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            20,
            20,
            20 + MediaQuery.of(context).viewInsets.bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const Text(
                'Invia denaro',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _toController,
                decoration: const InputDecoration(
                  labelText: 'Destinatario (wallet ID)',
                  filled: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _amountController,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Importo',
                  filled: true,
                ),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () {
                    _sendMoney();
                    Navigator.of(context).pop();
                  },
                  child: const Text('Conferma invio'),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: <Widget>[
            Row(
              children: <Widget>[
                const CircleAvatar(
                  radius: 21,
                  backgroundColor: Color(0xFF1C2230),
                  child: Icon(Icons.person_outline),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        'Benvenuto',
                        style: Theme.of(
                          context,
                        ).textTheme.bodyMedium?.copyWith(color: Colors.white70),
                      ),
                      const Text(
                        'Pokoin Wallet',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () {},
                  icon: const Icon(Icons.notifications_none),
                ),
              ],
            ),
            const SizedBox(height: 18),
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(28),
                gradient: const LinearGradient(
                  colors: <Color>[Color(0xFF775CFF), Color(0xFF2F7BFF)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const Text(
                    'Saldo totale',
                    style: TextStyle(color: Colors.white70),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    '${_balance.toStringAsFixed(2)} PKN',
                    style: const TextStyle(
                      fontSize: 36,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.2,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Wallet ID: pk_test_001',
                    style: TextStyle(color: Colors.white70),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: <Widget>[
                _QuickActionButton(
                  icon: Icons.arrow_upward_rounded,
                  label: 'Invia',
                  onTap: _openSendSheet,
                ),
                _QuickActionButton(
                  icon: Icons.arrow_downward_rounded,
                  label: 'Ricevi',
                  onTap: _receiveDemo,
                ),
                _QuickActionButton(
                  icon: Icons.currency_exchange,
                  label: 'Scambia',
                  onTap: () {},
                ),
                _QuickActionButton(
                  icon: Icons.add_card_rounded,
                  label: 'Top up',
                  onTap: () {},
                ),
              ],
            ),
            const SizedBox(height: 22),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: <Widget>[
                Text(
                  'Movimenti recenti',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                TextButton(onPressed: () {}, child: const Text('Vedi tutti')),
              ],
            ),
            if (_transactions.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('Nessuna transazione'),
                ),
              ),
            for (final WalletTx tx in _transactions) ...<Widget>[
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFF151A24),
                  borderRadius: BorderRadius.circular(18),
                ),
                child: ListTile(
                  leading: CircleAvatar(
                    backgroundColor: tx.direction == TxDirection.inbound
                        ? const Color(0x2038D39F)
                        : const Color(0x20FF5F7A),
                    child: Icon(
                      tx.direction == TxDirection.inbound
                          ? Icons.call_received_rounded
                          : Icons.call_made_rounded,
                      color: tx.direction == TxDirection.inbound
                          ? const Color(0xFF38D39F)
                          : const Color(0xFFFF5F7A),
                    ),
                  ),
                  title: Text(tx.label),
                  subtitle: Text(_formatDate(tx.at)),
                  trailing: Text(
                    '${tx.direction == TxDirection.inbound ? '+' : '-'}${tx.amount.toStringAsFixed(2)}',
                    style: TextStyle(
                      color: tx.direction == TxDirection.inbound
                          ? const Color(0xFF38D39F)
                          : const Color(0xFFFF5F7A),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _formatDate(DateTime at) {
    final String twoDigitsMinutes = at.minute.toString().padLeft(2, '0');
    final String twoDigitsDay = at.day.toString().padLeft(2, '0');
    final String twoDigitsMonth = at.month.toString().padLeft(2, '0');
    return '$twoDigitsDay/$twoDigitsMonth ${at.hour}:$twoDigitsMinutes';
  }
}

class _QuickActionButton extends StatelessWidget {
  const _QuickActionButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(18),
          child: Ink(
            width: 68,
            height: 68,
            decoration: BoxDecoration(
              color: const Color(0xFF151A24),
              borderRadius: BorderRadius.circular(18),
            ),
            child: Icon(icon, color: Colors.white),
          ),
        ),
        const SizedBox(height: 6),
        Text(label, style: const TextStyle(color: Colors.white70)),
      ],
    );
  }
}

enum TxDirection { inbound, outbound }

class WalletTx {
  WalletTx({
    required this.label,
    required this.amount,
    required this.direction,
    required this.at,
  });

  final String label;
  final double amount;
  final TxDirection direction;
  final DateTime at;
}
