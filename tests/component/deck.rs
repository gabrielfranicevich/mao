use std::collections::HashSet;

use mao::{Card, Deck, DeckError, DrawMode};
use rand::{SeedableRng, rngs::StdRng};

fn rng() -> StdRng {
  StdRng::seed_from_u64(42)
}

#[test]
fn without_replacement_starts_with_one_complete_deck() {
  let deck = Deck::new(DrawMode::WithoutReplacement);

  assert_eq!(deck.deck_count(), 1);
  assert_eq!(deck.available_count(), Card::COUNT);
}

#[test]
fn without_replacement_does_not_repeat_cards_before_exhaustion() {
  let mut deck = Deck::new(DrawMode::WithoutReplacement);
  let mut rng = rng();
  let drawn = (0..Card::COUNT)
    .map(|_| deck.draw(&mut rng).card)
    .collect::<HashSet<_>>();

  assert_eq!(drawn.len(), Card::COUNT);
  assert_eq!(deck.available_count(), 0);
  assert_eq!(deck.deck_count(), 1);
}

#[test]
fn without_replacement_adds_a_deck_when_exhausted() {
  let mut deck = Deck::new(DrawMode::WithoutReplacement);
  let mut rng = rng();

  for _ in 0..Card::COUNT {
    deck.draw(&mut rng);
  }

  deck.draw(&mut rng);

  assert_eq!(deck.deck_count(), 2);
  assert_eq!(deck.available_count(), Card::COUNT - 1);
}

#[test]
fn played_cards_become_available_again() {
  let mut deck = Deck::new(DrawMode::WithoutReplacement);
  let mut rng = rng();
  let card = deck.draw(&mut rng);

  assert_eq!(deck.available_count(), Card::COUNT - 1);

  deck.return_to_deck(card).unwrap();

  assert_eq!(deck.available_count(), Card::COUNT);
}

#[test]
fn a_card_cannot_be_returned_twice() {
  let mut deck = Deck::new(DrawMode::WithoutReplacement);
  let mut rng = rng();
  let card = deck.draw(&mut rng);

  deck.return_to_deck(card).unwrap();

  assert_eq!(
    deck.return_to_deck(card),
    Err(DeckError::AlreadyAvailable)
  );
}

#[test]
fn random_mode_does_not_track_a_finite_inventory() {
  let mut deck = Deck::new(DrawMode::Random);
  let mut rng = rng();

  for _ in 0..(Card::COUNT * 3) {
    deck.draw(&mut rng);
  }

  assert_eq!(deck.deck_count(), 0);
  assert_eq!(deck.available_count(), 0);
}
