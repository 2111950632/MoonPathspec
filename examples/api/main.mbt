///|
fn main {
  let paths = [
    "docs/a[draft].txt", "docs/generated[draft].txt", "docs/internal[draft].txt",
    "docs/sub/a[draft].txt", "docs/ad.txt", "LICENSE",
  ]
  // Only direct draft documents with publish set and generated unset qualify.
  // Escaped brackets stay literal while the preceding star remains a wildcard.
  let plan = @moonpathspec.compile([
    ":(top,glob,attr:publish -generated)docs/*\\[draft\\].txt", ":(top,literal)LICENSE",
    ":(top,exclude,literal)docs/internal[draft].txt",
  ]).unwrap()
  let attribute = fn(path, name) {
    match name {
      "publish" => @moonpathspec.AttributeValue::Set
      "generated" =>
        if path == "docs/generated[draft].txt" {
          @moonpathspec.AttributeValue::Set
        } else {
          @moonpathspec.AttributeValue::Unset
        }
      _ => @moonpathspec.AttributeValue::Unspecified
    }
  }
  let result = @moonpathspec.select(plan, paths, attribute~).unwrap()
  if result.selected != ["docs/a[draft].txt", "LICENSE"] {
    abort("unexpected selected files")
  }
  for path in result.selected {
    println(path)
  }
  let reason = @moonpathspec.explain(
    plan,
    "docs/internal[draft].txt",
    attribute~,
  ).unwrap()
  if reason.selected || reason.included_by != [0] || reason.excluded_by != [2] {
    abort("unexpected exclusion explanation")
  }
  println("docs/internal[draft].txt: " + reason.reason)
}
