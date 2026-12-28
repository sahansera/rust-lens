fn main() {
    let a = String::from("Hello");
    let b = a;
    assert_eq!(b, "Hello");
    drop(b);
}
