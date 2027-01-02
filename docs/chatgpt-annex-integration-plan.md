# ChatGPT integration with Annex

Annex stores notes as plain Markdown. An optional, separately maintained research companion now provides read-only access to saved notes from ChatGPT through the Model Context Protocol (MCP). The companion runs independently of the Annex web application.

## Current deployment

The companion was deployed on the existing Debian 12 VPS after it was resized to 2 GiB of RAM with one vCPU on January 1–2, 2027. The original 10 GiB disk was retained, and Terraform reflects the new size.

The private ChatGPT connection uses WorkOS OAuth and an outbound Secure MCP Tunnel to the companion's loopback-only endpoint. The service can search and read saved Markdown and run bounded offline Python analysis on read-only snapshots. The live service uses a private read-only mount with supplementary group access scoped to its own service. Existing excluded paths, including settings, media, trash and sync internals, are masked, and the worker has no direct access to the note store.

The synthetic deployment passed 51 tests and 368 Annex health checks with no failures. Live-note access was subsequently enabled and verified through the authenticated connector with search, reading and Python across the 650 eligible notes. The deployment and operational details are maintained in the separate private companion repository.

## Integration boundary

- Annex manages editing, authentication, synchronization and note history. Its normal installation and deployment require no changes for users who do not run a companion service.
- The read-only companion follows [Annex’s file selection rules](../server/lib/fileStore.ts) and [note format](../server/lib/noteParser.ts). It reads saved notes and excludes settings, temporary files, trash and symlinks.
- A companion should manage its own authentication, permissions and deployment. Keep credentials and private note data out of source control. Run any untrusted analysis in an isolated environment with access only to the selected input.

For the storage model and browser API, see the [Annex specification](../SPEC.md).
