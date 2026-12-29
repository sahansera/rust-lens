const L=(name,state,kind='')=>({name,state,kind});
const S=(line,title,desc,left,right,flow='',phase='Runtime')=>({line,title,desc,left,right,flow,phase});
const T = (line, title, desc, event, phase = "Runtime") => ({
  line, title, desc, event, phase, trace: true,
});

export const lessons=[
{
  title: "How Rust thinks",
  category: "The mental model",
  lead: "Follow a Rust program from source code to a running executable. Then watch it create, use and release a String.",
  left: "Build time",
  right: "Runtime",
  code: ['fn main() {', '    let name = String::from("Rust");', '    println!("{name}");', '}'],
  steps: [
    S(
      null,
      "From source to a running program",
      "The build pipeline is what happens between writing Rust source and getting an executable. The build checks and compiles your code. Running the executable is a separate stage.",
      [L("Build the program", "Source code becomes an executable")],
      [L("Run the program", "The executable runs your instructions")],
      "Source code → executable → running program",
      "Overview",
    ),
    S(
      null,
      "Compile the program",
      "When you run cargo build, Cargo coordinates the build. The Rust compiler, rustc, checks types and ownership and produces an executable. The program is ready to launch.",
      [L("cargo build", "Start the build"), L("rustc", "Check and compile the code", "success")],
      [L("Executable", "Ready to launch")],
      "Build output → executable",
      "Compile time",
    ),
    S(
      0,
      "Start execution",
      "Run the executable to start the program. cargo run is a shortcut that builds any changes first and then launches it. The statements in main now begin to run.",
      [L("Executable", "Built from your Rust source")],
      [L("main()", "Execution reaches your code", "success")],
      "The program enters main",
    ),
    T(1, "Allocate a String", "When this line runs, String::from allocates space for the text. The binding name owns the String.", { kind: "allocate", name: "name", value: "Rust" }),
    T(2, "Print the value", "Printing borrows the existing string for formatting. The allocation still belongs to name."),
    T(3, "Drop at scope end", "When main reaches the end of its scope, the program drops the String and releases its allocation.", { kind: "drop", name: "name" }),
  ],
compare:{'C#':['var name = new StringBuilder("Rust");\nConsole.WriteLine(name);','The GC can reclaim unreachable objects later; Rust drops ordinary owned resources deterministically.'],Go:['name := "Rust"\nfmt.Println(name)','Go builds native binaries too, but uses a runtime GC. Rust checks borrowing at compile time.'],TypeScript:['const name = "Rust";\nconsole.log(name);','TypeScript types are erased; JavaScript manages memory at runtime.'],Python:['name = "Rust"\nprint(name)','CPython uses reference counting and a cyclic collector. Rust uses ownership and explicit shared ownership when needed.'],'C++':['std::string name = "Rust";\nstd::cout << name;','C++ RAII also destroys local values at scope exit. Rust adds compile-time borrow checking.']},q:'When is the string allocation actually released?',opts:['During compilation','When its destructor runs at runtime','Only after a garbage collection cycle'],answer:1,feedback:'The compiler arranges destruction, but the allocator and destructor execute at runtime.'},
{title:'Syntax, not mystery',category:'Language foundations',lead:'Translate the syntax you already recognize, and see how bindings, mutability and expression results fit together.',left:'Bindings',right:'Expression results',code:['fn double(x: i32) -> i32 {','    x * 2','}','fn main() {','    let mut count = 10;','    count = double(count);','    let label = count.to_string();','}'],steps:[
S(0,'Read the function signature','fn declares a function. x: i32 describes the parameter type, and -> i32 is the return type.',[L('x: i32','32-bit integer')],[L('-> i32','Return type')],'Signature','Compile time'),
S(4,'Create a mutable binding','let declares a binding; mut permits reassignment. The inferred type is i32.',[L('count: i32','10','owner')],[],'Create count'),
S(1,'Evaluate an expression','The integer is copied into double. Its final expression has no semicolon and becomes the return value.',[L('count','10'),L('x','10 — copied')],[L('x * 2','20','success')],'Return 20'),
S(5,'Assign a result','A mutable binding can be reassigned to a value of its existing type.',[L('count','20','owner')],[],'Update count'),
S(6,'Convert to text','to_string() produces an owned String. A new binding can have a different type.',[L('count: i32','20'),L('label: String','Owns text','owner')],[L('"20"','String bytes','owner')],'New String')],
compare:{'C#':['int Double(int x) {\n    return x * 2;\n}\nvar count = 10;','Rust can return the final expression without a semicolon; bindings are immutable unless marked mut.'],Go:['func double(x int32) int32 {\n    return x * 2\n}\ncount := int32(10)','Rust places the type after a colon and uses -> for the return type.'],TypeScript:['function double(x: number): number {\n  return x * 2;\n}\nlet count = 10;','Type annotations feel familiar; Rust has fixed-width integer types.'],Python:['def double(x: int) -> int:\n    return x * 2\ncount = 10','Rust signatures resemble annotated Python, but types are statically enforced.'],'C++':['int double_value(int x) {\n    return x * 2;\n}\nint count = 10;','Rust uses fn and explicit binding mutability.']},q:'What happens if you add a semicolon after x * 2?',opts:['The function still returns the integer','The block evaluates to () and the declared return type fails','The result becomes mutable'],answer:1,feedback:'Without an explicit return, the final expression must produce the declared return type.'},
{title:'Ownership & moves',category:'Memory model',lead:'Watch ownership move from one binding to another while the same heap allocation stays in place.',source: "ownership",steps:[
T(1, "Allocate once", "The String owns the allocation for its bytes.", 0),
T(2, "Move the String", "The assignment transfers ownership of the existing allocation. a can no longer be used.", 1),
T(3, "Use the new owner", "Printing borrows b for formatting. b still owns the allocation."),
T(4, "Why a cannot be used", "Uncommenting the print of a would make rustc reject the program.", undefined, "Compile time"),
T(5, "Drop the owner", "drop consumes b and releases its allocation.", 2)],
compare:{'C#':['var a = new List<int> { 1, 2, 3 };\nvar b = a;\nConsole.WriteLine(a.Count);','Reference assignment shares the object. Rust String assignment moves ownership.'],Go:['a := []int{1, 2, 3}\nb := a\nfmt.Println(a)','Slice assignment copies a descriptor; both can share an array. Rust Vec assignment moves ownership.'],TypeScript:['const a = [1, 2, 3];\nconst b = a;\nconsole.log(a);','Both names refer to the array. Rust makes owning moves explicit in its type rules.'],Python:['a = [1, 2, 3]\nb = a\nprint(a)','Python names can point to the same object; a Rust owning move invalidates the old binding.'],'C++':['auto a = std::make_unique<std::string>("Hello");\nauto b = std::move(a);','unique_ptr move is a close conceptual analogy, but Rust rejects use of a moved binding at compile time.']},q:'After let b = a; how many heap allocations contain the original Hello bytes?',opts:['One — b owns it','Two — a and b each own a copy','Zero — assignment destroys the bytes'],answer:0,feedback:'The String handle moves; the heap allocation stays in place.'},
{title:'Borrowing & mutation',category:'Memory model',lead:'Lend access to values without transferring ownership. Explore shared and exclusive access, and see a conflicting borrow get rejected.',code:['fn main() {','    let mut name = String::from("Hi");','    let r = &name;','    println!("{r}");','    let w = &mut name;','    w.push_str(" Rust");','    println!("{name}");','}'],steps:[
T(1, "Own a mutable String", "name owns the allocation. The mut keyword allows mutable access.", { kind: "allocate", name: "name", value: "Hi" }),
T(2, "Share access", "&name gives r read access to the same String.", { kind: "borrow", from: "name", to: "r", mutable: false }),
T(3, "Last use of r", "After the print, the shared borrow no longer needs to remain active.", { kind: "end_borrow", name: "r" }),
T(4, "Borrow exclusively", "&mut grants w exclusive access because r is no longer used.", { kind: "borrow", from: "name", to: "w", mutable: true }),
T(5, "Modify the String", "w appends through the exclusive borrow. The model tracks the String as one allocation even if its actual buffer grows.", { kind: "write", through: "w", value: "Hi Rust" }),
T(6, "Owner can read again", "w is no longer needed after its last use. name can now be read directly.", { kind: "end_borrow", name: "w" })],
compare:{'C#':['void Read(string value) {\n    Console.WriteLine(value);\n}','C# passes reference values by default for reference types; Rust references carry ownership and aliasing constraints.'],Go:['func update(p *string) {\n    *p += " Rust"\n}','Go pointers can coexist even when they permit mutation. Rust prevents conflicting mutable borrows.'],TypeScript:['function read(value: Readonly<{name: string}>) {\n  console.log(value.name);\n}','Readonly is a compile-time property restriction; Rust also enforces borrow validity and aliasing.'],Python:['def read(value: str):\n    print(value)','Python has no general borrow checker. Strings themselves are immutable.'],'C++':['void read(const std::string& s) {}\nvoid update(std::string& s) {}','Rust references resemble C++ references, with enforced lifetime and exclusivity rules.']},q:'Can you use r again after creating w and before mutating through w?',opts:['Yes, shared and mutable borrows may always overlap','No, because overlapping shared and exclusive access conflicts','Yes, because both are independent String copies'],answer:1,feedback:'If r is used again, its borrow must remain valid and would conflict with w.'},
{title:'Structs & access',category:'Data modelling',lead:'Separate data and behavior like Go, then use module privacy and receiver types to control access.',left:'Module: banking',right:'External caller',code:['mod banking {','    pub struct Account {','        balance: i64,','    }','    impl Account {','        pub fn new() -> Self {','            Self { balance: 0 }','        }','        pub fn deposit(&mut self, cents: i64) {','            self.balance += cents;','        }','    }','}',
  '',
  'fn main() {',
  '    let mut account = banking::Account::new();',
  '    account.deposit(500);',
  '    // account.balance = 0; // private to banking',
  '}'],steps:[
S(1,'Declare a public type','pub exposes Account through an accessible module path. Its fields remain private by default.',[L('pub Account','Exposed type','success'),L('balance: i64','Private field')],[L('Account','Can name type','success')],'Public type, private field','Compile time'),
S(5,'Construct through an API','new is an associated function, similar to a static factory. Self refers to Account.',[L('Account::new()','Public factory','success')],[L('Account::new()','Allowed','success')],'Construct a value','Compile time'),
S(8,'Control access through self','&mut self requests a mutable borrow of the instance so the method can change its fields.',[L('deposit(&mut self, ...)','Public mutating method','success')],[L('account.deposit(500)','Allowed when mutable','success')],'Borrow for mutation','Compile time'),
S(17,'Private field access','Uncomment the assignment in main and rustc will reject it. main is outside banking, so it must use the public deposit method.',[L('balance','Private')],[L('account.balance = 0','Rejected','error')],'Access denied','Compile time')],
compare:{'C#':['public class Account {\n    private long balance;\n    public void Deposit(long cents) {\n        balance += cents;\n    }\n}','Rust separates fields and methods with struct and impl. Privacy is module-based, not class-based.'],Go:['type Account struct { balance int64 }\nfunc (a *Account) Deposit(cents int64) {\n    a.balance += cents\n}','Go uses a pointer receiver and capitalization; Rust uses &mut self and pub.'],TypeScript:['class Account {\n  private balance = 0;\n  deposit(cents: number) { this.balance += cents; }\n}','The receiver makes access explicit in Rust. Private fields follow module visibility.'],Python:['class Account:\n    def __init__(self): self._balance = 0\n    def deposit(self, cents): self._balance += cents','Python largely uses conventions for privacy; Rust enforces privacy at compile time.'],'C++':['class Account {\n    long balance = 0;\npublic:\n    void deposit(long cents) { balance += cents; }\n};','C++ has class privacy and const methods; Rust has module privacy and receiver borrowing.']},q:'Does pub struct Account automatically expose balance?',opts:['Yes — all fields become public','No — the field also needs pub','Only when Account is mutable'],answer:1,feedback:'Type visibility and field visibility are separate.'},
{title:'Modules & crates',category:'Project organisation',lead:'Navigate the module tree with familiar Go-style encapsulation, using Rust’s more explicit hierarchy.',left:'Crate tree',right:'Path resolution',code:['mod banking {','    pub mod accounts {','        pub fn create() {}','    }','    fn internal() {}','}','use banking::accounts::create;','fn main() {','    create();','}'],steps:[
S(0,'Declare a module','A crate is what Rust compiles as a unit. For this executable, main.rs is the crate root. mod banking declares a module inside it.',[L('crate root','main.rs'),L('banking','Child module','owner')],[],'Module tree','Compile time'),
S(1,'Build a nested namespace','accounts is a child of banking, accessible through its parent path.',[L('crate','Root'),L('banking::accounts','Public child','success')],[L('crate::banking::accounts','Absolute crate path')],'Nested modules','Compile time'),
S(6,'Bring a name into scope','use imports an existing path into the current scope. It does not declare the module or copy its code.',[L('banking::accounts::create','Existing function')],[L('create','Local name','success')],'Shorten the path','Compile time'),
S(8,'Resolve the call','The short name resolves to the public function. Private sibling functions are not automatically accessible.',[L('accounts::create','Public function','success'),L('banking::internal','Private function')],[L('create()','Allowed','success'),L('banking::internal()','Rejected','error')],'Visibility checked','Compile time')],
compare:{'C#':['using MyApp.Banking;\nAccount.Create();','Namespaces make names available, but Rust modules also define privacy boundaries.'],Go:['import "myapp/banking"\nbanking.Create()','Go packages have package-level privacy. Rust modules have parent/child visibility and explicit declarations.'],TypeScript:['import { create } from "./banking";\ncreate();','use brings a path into scope; mod declares the module itself.'],Python:['from banking import create\ncreate()','Rust modules are checked and compiled statically, rather than imported dynamically at runtime.'],'C++':['namespace banking { void create(); }\nusing banking::create;','Rust use resembles using declarations, with a hierarchical module visibility system.']},q:'What does use banking::accounts::create; do?',opts:['Allocates a new copy at runtime','Declares a new module','Brings the existing function name into scope'],answer:2,feedback:'mod declares a module; use introduces an existing path into scope.'}
];

const borrowing = lessons[3];
borrowing.variant = {
  code: [ ...borrowing.code.slice(0, 3), borrowing.code[4], borrowing.code[3], ...borrowing.code.slice(5) ],
  steps: [
    ...borrowing.steps.slice(0, 2),
    T(3, "Overlapping borrows", "r must remain valid for the print below. The exclusive borrow conflicts with that shared access.", borrowing.steps[3].event, "Compile time"),
  ],
};
