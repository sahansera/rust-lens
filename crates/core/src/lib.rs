//! A small educational ownership state machine, not a compiler or interpreter.
//! Each event transforms a conceptual memory snapshot; rejected events are atomic.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub type AllocationId = u64;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Binding {
    Owner { allocation: AllocationId },
    Shared { allocation: AllocationId },
    Exclusive { allocation: AllocationId },
    Moved,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Event {
    Allocate { name: String, value: String },
    Move { from: String, to: String },
    Clone { from: String, to: String },
    Borrow { from: String, to: String, mutable: bool },
    EndBorrow { name: String },
    Write { through: String, value: String },
    Drop { name: String },
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Snapshot {
    pub bindings: BTreeMap<String, Binding>,
    pub allocations: BTreeMap<AllocationId, String>,
    #[serde(skip)]
    next_id: AllocationId,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Error {
    UnknownBinding,
    BindingExists,
    NotOwner,
    BorrowConflict,
    NotBorrow,
    NotMutable,
    AllocationOverflow,
}

impl Snapshot {
    pub fn apply(&mut self, event: &Event) -> Result<(), Error> {
        let mut next = self.clone();
        next.apply_inner(event)?;
        *self = next;
        Ok(())
    }

    fn binding(&self, name: &str) -> Result<&Binding, Error> {
        self.bindings.get(name).ok_or(Error::UnknownBinding)
    }

    fn new_name(&self, name: &str) -> Result<(), Error> {
        if self.bindings.contains_key(name) {
            Err(Error::BindingExists)
        } else {
            Ok(())
        }
    }

    fn owner(&self, name: &str) -> Result<AllocationId, Error> {
        match self.binding(name)? {
            Binding::Owner { allocation } => Ok(*allocation),
            _ => Err(Error::NotOwner),
        }
    }

    fn active_borrows(&self, id: AllocationId) -> (bool, bool) {
        self.bindings.values().fold((false, false), |(shared, exclusive), b| {
            match b {
                Binding::Shared { allocation } if *allocation == id => (true, exclusive),
                Binding::Exclusive { allocation } if *allocation == id => (shared, true),
                _ => (shared, exclusive),
            }
        })
    }

    fn unborrowed(&self, id: AllocationId) -> Result<(), Error> {
        if self.active_borrows(id) != (false, false) {
            Err(Error::BorrowConflict)
        } else {
            Ok(())
        }
    }

    fn allocate(&mut self, name: &str, value: String) -> Result<(), Error> {
        self.new_name(name)?;
        let id = self.next_id;
        self.next_id = id.checked_add(1).ok_or(Error::AllocationOverflow)?;
        self.allocations.insert(id, value);
        self.bindings.insert(name.to_owned(), Binding::Owner { allocation: id });
        Ok(())
    }

    fn apply_inner(&mut self, e: &Event) -> Result<(), Error> {
        match e {
            Event::Allocate { name, value } => self.allocate(name, value.clone()),
            Event::Move { from, to } => {
                let id = self.owner(from)?;
                self.unborrowed(id)?;
                self.new_name(to)?;
                self.bindings.insert(from.clone(), Binding::Moved);
                self.bindings.insert(to.clone(), Binding::Owner { allocation: id });
                Ok(())
            }
            Event::Clone { from, to } => {
                let id = self.owner(from)?;
                if self.active_borrows(id).1 { return Err(Error::BorrowConflict); }
                let value = self.allocations.get(&id).ok_or(Error::UnknownBinding)?.clone();
                self.allocate(to, value)
            }
            Event::Borrow { from, to, mutable } => {
                let id = self.owner(from)?;
                self.new_name(to)?;
                let (shared, exclusive) = self.active_borrows(id);
                if exclusive || (*mutable && shared) { return Err(Error::BorrowConflict); }
                let b = if *mutable { Binding::Exclusive { allocation: id } }
                    else { Binding::Shared { allocation: id } };
                self.bindings.insert(to.clone(), b);
                Ok(())
            }
            Event::EndBorrow { name } => {
                match self.binding(name)? {
                    Binding::Shared { .. } | Binding::Exclusive { .. } => {
                        self.bindings.remove(name);
                        Ok(())
                    }
                    _ => Err(Error::NotBorrow),
                }
            }
            Event::Write { through, value } => {
                let id = match self.binding(through)? {
                    Binding::Exclusive { allocation } => *allocation,
                    Binding::Owner { allocation } => {
                        self.unborrowed(*allocation)?;
                        *allocation
                    }
                    _ => return Err(Error::NotMutable),
                };
                self.allocations.insert(id, value.clone());
                Ok(())
            }
            Event::Drop { name } => {
                let id = self.owner(name)?;
                self.unborrowed(id)?;
                self.bindings.insert(name.clone(), Binding::Moved);
                self.allocations.remove(&id);
                Ok(())
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Frame {
    pub index: usize,
    pub event: Event,
    pub snapshot: Snapshot,
    pub rejected: Option<Error>,
}

/// A trace stops at the first rejected event. Rejection does not mutate the state.
pub fn simulate(events: &[Event]) -> Vec<Frame> {
    let mut snapshot = Snapshot::default();
    let mut frames = Vec::with_capacity(events.len());
    for (index, event) in events.iter().enumerate() {
        let rejected = snapshot.apply(event).err();
        let stop = rejected.is_some();
        frames.push(Frame { index, event: event.clone(), snapshot: snapshot.clone(), rejected });
        if stop { break; }
    }
    frames
}

#[cfg(test)]
mod tests {
    use super::*;
    fn name(s: &str) -> String { s.into() }
    fn allocate() -> Event { Event::Allocate { name: name("a"), value: name("hello") } }
    fn borrow(to: &str, mutable: bool) -> Event {
        Event::Borrow { from: name("a"), to: name(to), mutable }
    }
    #[test]
    fn move_keeps_one_allocation_and_invalidates_source() {
        let frames = simulate(&[allocate(), Event::Move { from: name("a"), to: name("b") }]);
        let state = &frames[1].snapshot;
        assert_eq!(state.allocations.len(), 1);
        assert_eq!(state.bindings["a"], Binding::Moved);
        assert_eq!(state.bindings["b"], Binding::Owner { allocation: 0 });
    }
    #[test]
    fn clone_has_independent_allocation() {
        let frames = simulate(&[allocate(), Event::Clone { from: name("a"), to: name("b") },
            Event::Write { through: name("b"), value: name("changed") }]);
        assert_eq!(frames[2].snapshot.allocations[&0], "hello");
        assert_eq!(frames[2].snapshot.allocations[&1], "changed");
    }
    #[test]
    fn conflicting_borrow_is_atomic_and_stops_trace() {
        let frames = simulate(&[allocate(), borrow("r", false), borrow("w", true),
            Event::Drop { name: name("a") }]);
        assert_eq!(frames.len(), 3);
        assert_eq!(frames[2].rejected, Some(Error::BorrowConflict));
        assert_eq!(frames[1].snapshot, frames[2].snapshot);
    }
    #[test]
    fn last_borrow_ends_then_mutation_and_drop_are_valid() {
        let frames = simulate(&[allocate(), borrow("r", false),
            Event::EndBorrow { name: name("r") }, borrow("w", true),
            Event::Write { through: name("w"), value: name("updated") },
            Event::EndBorrow { name: name("w") }, Event::Drop { name: name("a") }]);
        assert!(frames.iter().all(|f| f.rejected.is_none()));
        assert_eq!(frames[4].snapshot.allocations[&0], "updated");
        assert!(frames[6].snapshot.allocations.is_empty());
    }
    #[test]
    fn drop_while_borrowed_is_rejected() {
        let frames = simulate(&[allocate(), borrow("r", false), Event::Drop { name: name("a") }]);
        assert_eq!(frames[2].rejected, Some(Error::BorrowConflict));
        assert_eq!(frames[2].snapshot.allocations.len(), 1);
    }
}
