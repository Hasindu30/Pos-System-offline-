---
description: How to package the POS system for a client
---

Follow these steps to create a new release:

1. Update the version in `package.json` (e.g., from `1.0.0` to `1.0.1`).
2. Run the build command:
```powershell
npm run build
```
3. Retrieve the installer from the `release` folder:
`d:\my web sites\pos system\release`
4. Send the `.exe` file to the client.
