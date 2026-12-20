# Brightdesk Forms — Offline-First and Rust Implementation Status

**Repository:** `Brightdesk-Forms`  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Rust native support inventory

No Rust Cargo workspace or `src/rust-engine.js` wrapper is currently present on main.

**Candidate workload to profile:** Profile large local response batches, validation passes, conditional/branching rule evaluation and response aggregation. Keep the response store local; add Rust only for a measured high-volume operation.

Required outcome:
- Add a small Rust N-API component only if benchmark evidence shows benefit for real, local Forms response processing.
- Keep the existing JavaScript validation and form semantics as the compatibility baseline.
- Keep an equivalent JS fallback; package and test the native module in real distributables.
- Rust must validate input sizes and field types, be deterministic and bounded, avoid panics at N-API boundaries and never access the network.
- Use synthetic form submissions for tests and benchmarks; never put real customer responses in logs or fixtures.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, save, close and reopen forms | Not yet evidenced | Outstanding |
| Product workflow: local validation, branching, local response collection/review and export | Not yet evidenced | Outstanding |
| Local search, import/export and processing | Not yet evidenced | Outstanding |
| Interrupted-save and response recovery | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No form definitions, response contents, filenames or paths leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Local data migration and response preservation while offline | Not yet evidenced | Outstanding |
| Rust native operation, JS fallback and real form-processing call site | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/N-API integration tests | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

Record repository, full commit SHA, product version, OS/version/architecture, network isolation method, test procedure, result, benchmark and CI/report link. Use synthetic responses only; never store customer content or local private paths in logs.

Documentation or generic CI alone does not satisfy product verification.

## Packaged Rust evidence, 20 December 2026

Commit `14aa6a19a2b7af372a8d6db392ca82e6b37bb1b2`, Node.js 26.14.0, Rust 1.100.1, Electron 45.8.0, GitHub-hosted runners.

| Build | Result | Rust inside the packaged program |
| --- | --- | --- |
| [Build win desktop installer](https://github.com/conz20/Brightdesk-Forms/actions/runs/50556082825/job/155996953158) | success | Loaded and gave the right answer (win32 x64) |
| [Build linux desktop installer](https://github.com/conz20/Brightdesk-Forms/actions/runs/50556082825/job/155996953112) | success | Loaded and gave the right answer (linux x64) |
| [Build mac desktop installer](https://github.com/conz20/Brightdesk-Forms/actions/runs/50556082825/job/155996953087) | success | Loaded and gave the right answer (darwin arm64) |

Benchmark on Linux x64 (two cores): Response export, JavaScript against Rust: 1,000 responses 0.92 and 0.30 ms; 10,000 responses 6.88 and 4.53 ms; 25,000 responses 19.78 and 8.83 ms. Same file, byte for byte.

**Not shown by these builds:** running the installer itself, upgrading, removing, and the offline and reconnection tests in section 8 of the contract.
