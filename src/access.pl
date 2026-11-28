% ============================================================
% LUMI access rules (Task L-20 / 2.07)
% Facts for people, protocols, entries, tags and grants,
% plus deny-by-default access rules.
% Written to load in Tau Prolog (and SWI-Prolog).
% ============================================================

% ---------- FACTS ----------

% person(PersonId).  Registered people.
person(alice).
person(bob).
person(carol).
person(dave).

% protocol(ProtocolId).
protocol(family).
protocol(friends).
protocol(legal).

% person_protocol(PersonId, ProtocolId).  Which protocol a person belongs to.
% dave has NO protocol on purpose.
person_protocol(alice, family).
person_protocol(bob, friends).
person_protocol(carol, legal).

% entry(EntryId, OwnerId).
entry(e1, mia).
entry(e2, mia).
entry(e3, mia).
entry(e4, mia).

% entry_tag(EntryId, Tag).
entry_tag(e1, diary).
entry_tag(e2, family).
entry_tag(e3, finance).
entry_tag(e4, health).
entry_tag(e4, family).

% grant(ProtocolId, Tag, Level).  Level: existence | summary | full
grant(family, family, full).
grant(family, diary, summary).
grant(friends, family, summary).
grant(friends, diary, existence).
grant(friends, health, existence).
grant(legal, finance, full).
grant(legal, health, summary).

% ---------- LEVELS ----------

% level_rank(Level, Rank): higher rank = more access.
level_rank(existence, 1).
level_rank(summary, 2).
level_rank(full, 3).

% ---------- RULES (deny by default) ----------

% A level is granted only if the person is registered, has a protocol,
% and that protocol has a grant on one of the entry's tags.
granted(Person, Entry, Level) :-
    person(Person),
    person_protocol(Person, Protocol),
    entry_tag(Entry, Tag),
    grant(Protocol, Tag, Level).

% Three access levels. A higher level includes the lower ones.
can_see_existence(Person, Entry) :-
    granted(Person, Entry, _), !.

can_see_summary(Person, Entry) :-
    granted(Person, Entry, summary), !.
can_see_summary(Person, Entry) :-
    granted(Person, Entry, full), !.

can_see_full(Person, Entry) :-
    granted(Person, Entry, full), !.

% highest(Person, Entry, Level): the best level the person has.
highest(Person, Entry, full)      :- can_see_full(Person, Entry), !.
highest(Person, Entry, summary)   :- can_see_summary(Person, Entry), !.
highest(Person, Entry, existence) :- can_see_existence(Person, Entry), !.
highest(_, _, none).

% access_level(Person, Entry, Level): Level is full, summary, existence
% or none. "none" is the default when nothing is granted.
access_level(Person, Entry, Level) :-
    highest(Person, Entry, Best),
    Level = Best.
