// This is a basic Flutter widget test.
//
// To perform an interaction with a widget in your test, use the WidgetTester
// utility in the flutter_test package. For example, you can send tap and scroll
// gestures. You can also use WidgetTester to find child widgets in the widget
// tree, read text, and verify that the values of widget properties are correct.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:pokoin_wallet/main.dart';

void main() {
  testWidgets('Wallet screen renders and allows demo receive', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(const PokoinApp());

    expect(find.text('Pokoin Wallet'), findsOneWidget);
    expect(find.text('1250.00 PKN'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.arrow_downward_rounded));
    await tester.pump();

    expect(find.text('1300.00 PKN'), findsOneWidget);
  });
}
