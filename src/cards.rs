use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Suit {
  Oros,
  Copas,
  Espadas,
  Bastos,
}

impl Suit {
  pub const ALL: [Self; 4] = [
    Self::Oros,
    Self::Copas,
    Self::Espadas,
    Self::Bastos,
  ];
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Card {
  pub suit: Suit,
  pub value: u8,
}

impl Card {
  pub const MIN_VALUE: u8 = 1;
  pub const MAX_VALUE: u8 = 12;
  pub const COUNT: usize = 48;

  pub const fn new(suit: Suit, value: u8) -> Option<Self> {
    if value >= Self::MIN_VALUE && value <= Self::MAX_VALUE {
      Some(Self { suit, value })
    } else {
      None
    }
  }

  pub fn all() -> Vec<Self> {
    Suit::ALL
      .into_iter()
      .flat_map(|suit| {
        (Self::MIN_VALUE..=Self::MAX_VALUE)
          .map(move |value| Self { suit, value })
      })
      .collect()
  }
}

impl fmt::Display for Suit {
  fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
    let name = match self {
      Self::Oros => "oros",
      Self::Copas => "copas",
      Self::Espadas => "espadas",
      Self::Bastos => "bastos",
    };

    formatter.write_str(name)
  }
}
