**This is an unsigned preview of Tenon.** The Mac app is signed only with a local, ad-hoc signature and is not notarized, nobody can check that these files come from their author, and there is no automatic update. Install it only if you trust where you got it.

## macOS (Apple silicon)

1. Download `tenon_<version>_arm64.zip` and unzip it.
2. Drag **Tenon.app** into **Applications**, then open it from there. Do not open it from Downloads: the sandbox protects the app's own files only at the place it was installed.
3. The first time, macOS refuses to open it. Open **System Settings → Privacy & Security** (隐私与安全性), scroll to the Security section and click **Open Anyway** (仍要打开); it asks for your login password. **Every new version has to be allowed again.**
4. The first time Tenon uses a saved key, the keychain asks: _"Tenon wants to use your confidential information stored in "com.yiongspace.tenon" in your keychain"_, and it wants your login keychain password. Click **Always Allow**; **Allow** lets it through only once. Seeing the question two or three times in a row is normal. Every new version is a new app to the keychain, so it asks again.

## Linux (Ubuntu and Debian, x64)

```
sudo apt install ./tenon_<version>_amd64.deb
```

This installs Tenon in `/opt/Tenon` together with bubblewrap, socat and ripgrep, which the command sandbox needs. Start it from the application menu.

- Ubuntu 24.04: on GitHub's 24.04 image the sandbox is active right after the install. On other machines, look at the sandbox status in Settings.
- Ubuntu 26.04: the sandbox is not available there, and every command asks for approval.
- Without a Secret Service keyring (gnome-keyring or similar), saved keys are kept only until the next restart, and Tenon does not say so.

## Logs

Tenon writes its log to `~/Library/Application Support/Tenon/profiles/local/personal/logs` (Linux: `~/.config/Tenon/profiles/local/personal/logs`); **Help → Open Logs Folder** opens it. Keys and tokens are removed before a line is written, and your home folder is written as `~`. A vendor's error text, an error shown in the window and a few background errors can still carry a little of your content, and project and file names are kept as they are.

## Known limits

- No signature to check, and a package replaced after it was published cannot be told apart from the original.
- It shares the keychain with a development build of Tenon on the same Mac: a key saved in one is found by the other. Connectors with the same name share their credentials, so deleting one in either app deletes credentials the other may still use. Both also use `~/Tenon/workspaces` for session folders.
- A debugger cannot be attached to the installed app, and `NODE_OPTIONS` and `NODE_EXTRA_CA_CERTS` have no effect on it; if you add a company root certificate that way, another way is needed.
- Only an Apple silicon Mac build and an x64 deb for Debian and Ubuntu; nothing for Intel Macs, Windows or other Linux distributions.
- The third-party software in the package is listed, with each license's full text, in `licenses/THIRD-PARTY-LICENSES.txt` of the resources folder: `Tenon.app/Contents/Resources/licenses/THIRD-PARTY-LICENSES.txt` on macOS, `/opt/Tenon/resources/licenses/THIRD-PARTY-LICENSES.txt` on Linux. The license of Tenon, the notice and the font license are in the same resources folder.
- Nobody has checked that the summary meets every legal requirement; the Rust libraries inside the keychain module are listed by name, version and license only (some versions are inferred, as the file says), and Electron's own third-party code is covered only by the two license files Electron ships.
