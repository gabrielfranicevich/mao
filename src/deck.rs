use std::collections::HashSet;

use rand::{Rng, seq::SliceRandom};

use crate::Card;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DrawMode {
  Random,
  WithoutReplacement,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct CardInstanceId(u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct CardInstance {
  pub id: CardInstanceId,
  pub card: Card,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DeckError {
  UnknownCard,
  AlreadyAvailable,
}

pub struct Deck {
  mode: DrawMode,
  available: Vec<CardInstance>,
  known_ids: HashSet<CardInstanceId>,
  available_ids: HashSet<CardInstanceId>,
  next_id: u64,
  deck_count: usize,
}

impl Deck {
  pub fn new(mode: DrawMode) -> Self {
    let mut deck = Self {
      mode,
      available: Vec::new(),
      known_ids: HashSet::new(),
      available_ids: HashSet::new(),
      next_id: 0,
      deck_count: 0,
    };

    if mode == DrawMode::WithoutReplacement {
      deck.add_pack();
    }

    deck
  }

  pub fn draw<R: Rng + ?Sized>(&mut self, rng: &mut R) -> CardInstance {
    match self.mode {
      DrawMode::Random => {
        let cards = Card::all();
        let card = *cards
          .choose(rng)
          .expect("the Spanish deck always contains cards");
        self.create_instance(card)
      }
      DrawMode::WithoutReplacement => {
        if self.available.is_empty() {
          self.add_pack();
        }

        let index = rng.gen_range(0..self.available.len());
        let instance = self.available.swap_remove(index);
        self.available_ids.remove(&instance.id);
        instance
      }
    }
  }

  pub fn return_to_deck(
    &mut self,
    instance: CardInstance,
  ) -> Result<(), DeckError> {
    if !self.known_ids.contains(&instance.id) {
      return Err(DeckError::UnknownCard);
    }

    if self.mode == DrawMode::Random {
      return Ok(());
    }

    if self.available_ids.contains(&instance.id) {
      return Err(DeckError::AlreadyAvailable);
    }

    self.available.push(instance);
    self.available_ids.insert(instance.id);
    Ok(())
  }

  pub fn available_count(&self) -> usize {
    self.available.len()
  }

  pub fn deck_count(&self) -> usize {
    self.deck_count
  }

  fn add_pack(&mut self) {
    for card in Card::all() {
      let instance = self.create_instance(card);
      self.available_ids.insert(instance.id);
      self.available.push(instance);
    }

    self.deck_count += 1;
  }

  fn create_instance(&mut self, card: Card) -> CardInstance {
    let instance = CardInstance {
      id: CardInstanceId(self.next_id),
      card,
    };

    self.next_id += 1;
    self.known_ids.insert(instance.id);
    instance
  }
}
