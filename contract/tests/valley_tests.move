#[test_only]
module warmer::valley_tests;

use sui::test_scenario::{Self as ts, Scenario};
use warmer::valley::{Self, Sky, Owner, Summer, Valley};

const KEEPER: address = @0xCAFE;
const STRANGER: address = @0xBAD;
const HOUR: u64 = 3_600_000;
/// From the start to the whale to the tree
const WALK: vector<u8> = vector[131, 214, 134, 190, 140, 162, 170, 170, 198, 178];

fun start(): Scenario {
    let mut s = ts::begin(KEEPER);
    valley::init_for_testing(s.ctx());
    s
}

/// The next transaction, exactly `hours` after the last one.
fun later(s: &mut Scenario, who: address, hours: u64) {
    let price = s.ctx().reference_gas_price();
    let tx = ts::ctx_builder_from_sender(who).set_reference_gas_price(price);
    s.next_with_context(tx.increment_clock_timestamp(hours * HOUR + 1));
}

/// A player closes their hands, `hours` after whatever happened last.
fun play(s: &mut Scenario, ticket: vector<u8>, lanterns: vector<u8>, hours: u64): u64 {
    later(s, KEEPER, hours);
    let mut sky: Sky = s.take_shared();
    let n = sky.close_hands(ticket, lanterns, 131, 200, WALK, s.ctx());
    ts::return_shared(sky);
    n
}

/// The same player walks on and lights some more, `hours` after whatever happened last.
fun walk_on(s: &mut Scenario, ticket: vector<u8>, lanterns: vector<u8>, hours: u64) {
    later(s, KEEPER, hours);
    s.with_shared!<Sky>(|sky, s| sky.bring_summer(ticket, lanterns, s.ctx()));
}

/// Where valley `n` is.
fun at(s: &mut Scenario, n: u64): address {
    s.next_tx(STRANGER);
    let sky: Sky = s.take_shared();
    let a = sky.address_of(n);
    ts::return_shared(sky);
    a
}

/// Look at the newest valley.
macro fun newest($s: &mut Scenario, $check: |&Valley|) {
    let s = $s;
    s.next_tx(STRANGER);
    let sky: Sky = s.take_shared();
    $check(sky.newest());
    ts::return_shared(sky);
}

/// Look at valley `n` in the hands of valley `n + 1`. Fails if it is anywhere else.
macro fun held($s: &mut Scenario, $n: u64, $check: |&Valley|) {
    let s = $s;
    let n = $n;
    let (me, holder) = (at(s, n), at(s, n + 1));
    s.next_tx(STRANGER);
    let v: Valley = s.take_from_address_by_id(holder, me.to_id());
    $check(&v);
    ts::return_to_address(holder, v);
}

/// Look at the summer of valley `n`. Fails if that valley doesn't have exactly one.
macro fun summer($s: &mut Scenario, $n: u64, $check: |&Summer|) {
    let s = $s;
    let home = at(s, $n);
    s.next_tx(STRANGER);
    assert!(ts::ids_for_address<Summer>(home).length() == 1);
    let v: Summer = s.take_from_address(home);
    $check(&v);
    ts::return_to_address(home, v);
}

fun is_summer(s: &mut Scenario, n: u64): bool {
    s.next_tx(STRANGER);
    let sky: Sky = s.take_shared();
    let yes = sky.is_summer(n);
    ts::return_shared(sky);
    yes
}

#[test]
fun the_first_valley_holds_nothing() {
    let mut s = start();
    assert!(play(&mut s, b"a", vector[0, 4, 2, 1], 0) == 1);
    let first = at(&mut s, 1);
    newest!(&mut s, |v| {
        assert!(object::id(v).to_address() == first);
        assert!(v.number() == 1 && !v.ours());
        assert!(v.holds().is_none() && v.held_by().is_none() && v.held_since().is_none());
        assert!(v.lanterns() == vector[b"whale".to_string(), b"tree".to_string(), b"ship".to_string(), b"lighthouse".to_string()]);
        let (x, z) = v.place();
        assert!(x == 131 && z == 200 && v.path() == WALK);
    });
    s.end();
}

#[test]
fun the_next_player_holds_the_one_before() {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    play(&mut s, b"b", vector[9, 8, 5, 4], 5);
    let (first, second) = (at(&mut s, 1), at(&mut s, 2));
    held!(&mut s, 1, |v| {
        assert!(v.number() == 1 && v.held_by() == option::some(second.to_id()));
        assert!((*v.held_since().borrow() - v.warm_since()) / HOUR == 5);
        assert!(v.lanterns().length() == 4 && v.lanterns()[0] == b"whale".to_string() && v.path() == WALK);
    });
    newest!(&mut s, |v| {
        assert!(v.number() == 2 && v.holds() == option::some(first.to_id()) && v.held_by().is_none());
        assert!(v.lanterns()[0] == b"telephone".to_string() && v.lanterns()[1] == b"town".to_string());
    });
    s.end();
}

#[test]
fun it_goes_all_the_way_down() {
    let mut s = start();
    let tickets = vector[b"a", b"b", b"c", b"d", b"e", b"f"];
    tickets.do!(|t| { play(&mut s, t, vector[0, 1, 2, 3], 1); });
    // Each is owned by the next, and by nobody else. The sky has the newest.
    5u64.do!(|i| {
        let (n, below, above) = (i + 1, at(&mut s, i), at(&mut s, i + 2));
        held!(&mut s, n, |v| {
            assert!(v.number() == n && v.held_by() == option::some(above.to_id()));
            assert!(v.holds() == if (n == 1) option::none() else option::some(below.to_id()));
        });
    });
    newest!(&mut s, |v| assert!(v.number() == 6));
    s.end();
}

#[test]
fun the_same_play_sent_twice_makes_one_valley() {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    assert!(play(&mut s, b"b", vector[0, 1, 2, 3], 0) == 2);
    play(&mut s, b"c", vector[0, 1, 2, 3], 0);
    // It comes back with the number it had, whatever else it says this time
    assert!(play(&mut s, b"b", vector[4, 5, 6, 7], 0) == 2);
    s.next_tx(STRANGER);
    let sky: Sky = s.take_shared();
    assert!(sky.count() == 3 && sky.made_by(b"b") == option::some(2) && sky.made_by(b"z").is_none());
    ts::return_shared(sky);
    held!(&mut s, 2, |v| assert!(v.lanterns()[0] == b"whale".to_string()));
    s.end();
}

// === Summer ===

#[test]
fun summer_finds_a_valley_that_somebody_holds() {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    play(&mut s, b"b", vector[4, 5, 6, 7], 0);
    play(&mut s, b"c", vector[4, 5, 6, 7], 0);
    assert!(!is_summer(&mut s, 1));
    walk_on(&mut s, b"a", vector[9, 7, 8, 6, 5, 4], 2);
    summer!(&mut s, 1, |v| {
        assert!(v.valley() == 1 && v.late_lanterns().length() == 6 && v.late_lanterns()[0] == b"telephone".to_string());
        assert!(v.since() / HOUR == 2);
    });
    // The valley is still where it was, and says what it said
    held!(&mut s, 1, |v| assert!(v.lanterns().length() == 4));
    assert!(is_summer(&mut s, 1) && !is_summer(&mut s, 2) && !is_summer(&mut s, 3));
    s.end();
}

#[test]
fun summer_comes_to_the_newest_and_stays_when_it_is_held() {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3, 4, 5, 6, 7], 0);
    walk_on(&mut s, b"a", vector[8, 9], 0);
    summer!(&mut s, 1, |v| assert!(v.late_lanterns() == vector[b"town".to_string(), b"telephone".to_string()]));
    play(&mut s, b"b", vector[0, 1, 2, 3], 0);
    held!(&mut s, 1, |v| assert!(v.number() == 1));
    summer!(&mut s, 1, |v| assert!(v.valley() == 1));
    s.end();
}

#[test]
fun all_ten_before_the_hands_close_is_summer_at_once() {
    let mut s = start();
    play(&mut s, b"a", vector[9, 8, 7, 6, 5, 4, 3, 2, 1, 0], 0);
    summer!(&mut s, 1, |v| assert!(v.late_lanterns().is_empty()));
    newest!(&mut s, |v| assert!(v.lanterns().length() == 10));
    // There is nothing left to light, and nothing happens
    walk_on(&mut s, b"a", vector[], 0);
    summer!(&mut s, 1, |v| assert!(v.late_lanterns().is_empty()));
    s.end();
}

#[test]
fun the_same_summer_sent_twice_comes_once() {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    walk_on(&mut s, b"a", vector[4, 5, 6, 7, 8, 9], 0);
    walk_on(&mut s, b"a", vector[4, 5, 6, 7, 8, 9], 0);
    summer!(&mut s, 1, |v| assert!(v.valley() == 1));
    s.end();
}

fun try_summer(ticket: vector<u8>, lanterns: vector<u8>) {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    walk_on(&mut s, ticket, lanterns, 0);
    s.end();
}

#[test, expected_failure(abort_code = valley::EStillWinter)]
fun nine_lanterns_are_not_summer() { try_summer(b"a", vector[4, 5, 6, 7, 8]) }

#[test, expected_failure(abort_code = valley::ENoSuchLantern)]
fun a_lantern_that_burns_already_cannot_be_lit() { try_summer(b"a", vector[3, 4, 5, 6, 7, 8, 9]) }

#[test, expected_failure(abort_code = valley::ENoSuchValley)]
fun summer_needs_a_valley() { try_summer(b"z", vector[4, 5, 6, 7, 8, 9]) }

#[test, expected_failure(abort_code = valley::ENotTheKeeper)]
fun strangers_cannot_bring_summer() {
    let mut s = start();
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    s.next_tx(STRANGER);
    s.with_shared!<Sky>(|sky, s| sky.bring_summer(b"a", vector[4, 5, 6, 7, 8, 9], s.ctx()));
    abort
}

// === Who may write ===

/// One of our own valleys.
fun ours(s: &mut Scenario, lanterns: vector<u8>) {
    s.next_tx(KEEPER);
    let owner: Owner = s.take_from_sender();
    s.with_shared!<Sky>(|sky, _| { sky.close_our_hands(&owner, b"ours", lanterns, 128, 128, WALK); });
    s.return_to_sender(owner);
}

#[test]
fun ours_never_pass_for_players() {
    let mut s = start();
    ours(&mut s, vector[0, 1, 2, 3, 4, 5, 6, 7]);
    newest!(&mut s, |v| assert!(v.ours() && v.lanterns().length() == 8));
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    held!(&mut s, 1, |v| assert!(v.ours()));
    newest!(&mut s, |v| assert!(!v.ours()));
    s.end();
}

#[test, expected_failure(abort_code = valley::ETooDark)]
fun ours_follow_the_same_rules() {
    let mut s = start();
    ours(&mut s, vector[0]);
    abort
}

#[test, expected_failure(abort_code = valley::ENotTheKeeper)]
fun strangers_cannot_write() {
    let mut s = start();
    s.next_tx(STRANGER);
    s.with_shared!<Sky>(|sky, s| sky.close_hands(b"a", vector[0, 1, 2, 3], 128, 128, WALK, s.ctx()));
    abort
}

/// Hand the keeper's job to someone else
fun hand_over(s: &mut Scenario) {
    s.next_tx(KEEPER);
    let owner: Owner = s.take_from_sender();
    s.with_shared!<Sky>(|sky, _| sky.set_keeper(&owner, STRANGER));
    s.return_to_sender(owner);
}

#[test]
fun a_new_keeper_takes_over() {
    let mut s = start();
    hand_over(&mut s);
    s.next_tx(STRANGER);
    s.with_shared!<Sky>(|sky, s| {
        sky.close_hands(b"a", vector[0, 1, 2, 3], 128, 128, WALK, s.ctx());
        assert!(sky.keeper() == STRANGER && sky.count() == 1);
    });
    s.end();
}

#[test, expected_failure(abort_code = valley::ENotTheKeeper)]
fun the_old_keeper_is_locked_out() {
    let mut s = start();
    hand_over(&mut s);
    play(&mut s, b"a", vector[0, 1, 2, 3], 0);
    abort
}

// === What a valley can be ===

fun try(lanterns: vector<u8>, x: u8, z: u8, path: vector<u8>) {
    let mut s = start();
    s.next_tx(KEEPER);
    s.with_shared!<Sky>(|sky, s| sky.close_hands(b"a", lanterns, x, z, path, s.ctx()));
    s.end();
}

#[test, expected_failure(abort_code = valley::ETooDark)]
fun three_lanterns_are_not_enough() { try(vector[0, 1, 2], 128, 128, WALK) }

#[test, expected_failure(abort_code = valley::ETooDark)]
fun nor_is_none() { try(vector[], 128, 128, WALK) }

#[test, expected_failure(abort_code = valley::ENoSuchLantern)]
fun there_is_no_eleventh_lantern() { try(vector[0, 1, 2, 10], 128, 128, WALK) }

#[test, expected_failure(abort_code = valley::ENoSuchLantern)]
fun nor_a_two_hundredth() { try(vector[0, 1, 2, 200], 128, 128, WALK) }

#[test, expected_failure(abort_code = valley::ENoSuchLantern)]
fun a_lantern_is_lit_once() { try(vector[0, 1, 2, 3, 1], 128, 128, WALK) }

#[test]
fun the_edge_of_the_valley_is_still_in_it() { try(vector[0, 1, 2, 3], 0, 128, vector[128, 0, 0, 128]) }

#[test, expected_failure(abort_code = valley::EOutsideTheValley)]
fun nobody_stands_outside() { try(vector[0, 1, 2, 3], 30, 30, WALK) }

#[test, expected_failure(abort_code = valley::EOutsideTheValley)]
fun nobody_walks_outside() { try(vector[0, 1, 2, 3], 128, 128, vector[128, 128, 30, 30, 128, 128]) }

#[test]
fun a_path_can_be_missing() { try(vector[0, 1, 2, 3], 128, 128, vector[]) }

#[test]
fun a_path_can_be_long() { try(vector[0, 1, 2, 3], 128, 128, vector::tabulate!(240, |_| 128)) }

#[test, expected_failure(abort_code = valley::ENoSuchPath)]
fun but_not_too_long() { try(vector[0, 1, 2, 3], 128, 128, vector::tabulate!(242, |_| 128)) }

#[test, expected_failure(abort_code = valley::ENoSuchPath)]
fun half_a_step_is_no_step() { try(vector[0, 1, 2, 3], 128, 128, vector[128, 128, 128]) }
