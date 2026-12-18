# Test strategy

Tests are organized from the smallest rules to complete runtime behavior.

- `unit/`: value objects and pure calculations.
- `component/`: isolated domain components such as decks and hands.
- `integration/`: complete game-engine workflows.
- `system/`: multi-player behavior, concurrency, and transport boundaries.

`tests/tree.rs` is the test-tree root and includes the levels explicitly. New tests should be added at the narrowest level that can verify the behavior. Higher-level tests should compose already-tested lower-level components rather than repeat their assertions.
