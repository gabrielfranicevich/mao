use mao::{Card, Suit};
use std::collections::HashSet;

#[test]
fn card_accepts_values_inside_the_spanish_deck() {
  assert!(Card::new(Suit::Oros, 1).is_some());
  assert!(Card::new(Suit::Bastos, 12).is_some());
}

#[test]
fn card_rejects_values_outside_the_spanish_deck() {
  assert!(Card::new(Suit::Oros, 0).is_none());
  assert!(Card::new(Suit::Oros, 13).is_none());
}

#[test]
fn full_deck_contains_forty_eight_distinct_cards() {
  let cards = Card::all();
  let unique = cards.iter().copied().collect::<HashSet<_>>();

  assert_eq!(cards.len(), Card::COUNT);
  assert_eq!(unique.len(), Card::COUNT);
}

#[test]
fn full_deck_contains_twelve_cards_per_suit() {
  for suit in Suit::ALL {
    let count = Card::all()
      .into_iter()
      .filter(|card| card.suit == suit)
      .count();

    assert_eq!(count, 12);
  }
}

#[test]
fn full_deck_contains_values_one_through_twelve() {
  for suit in Suit::ALL {
    let values = Card::all()
      .into_iter()
      .filter(|card| card.suit == suit)
      .map(|card| card.value)
      .collect::<HashSet<_>>();

    assert_eq!(values.len(), 12);
    assert!((1..=12).all(|value| values.contains(&value)));
  }
}
