# Publish Rust Foundations

## Review locally

1. Build the static site and run the verification commands in the [README](../README.md).
2. Complete the six lessons on desktop and mobile. Check the timeline, answers, saved progress, theme switch, and footer links. Confirm the ownership move and conflicting borrow match the examples.
3. Walk the first lesson with the keyboard and a screen reader. Check that the skip link reaches the lesson heading and that step changes announce the title and explanation.

## Publish the reviewed version

1. Commit the reviewed changes together. Push once and confirm the GitHub Actions tests and dependency advisory job pass.
2. Smoke-test the resulting build at the Rust Lens Netlify URL. Verify that an ownership lesson loads and that the Wasm asset uses `application/wasm` under the deployed content security policy.
3. After approval, merge the reviewed branch. Set the Rust Lens Netlify project's production branch to `main` and verify the production build.
4. Add `rust.sahansera.dev` to the Rust Lens project and confirm HTTPS works.
5. After explicit approval to open-source the code, change the GitHub repository visibility and check that the footer repository link works while signed out.
