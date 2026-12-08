# Install and connect Obsidian Sync Hub

Use the base URL of the server that hosts this guide. You need the local vault folder and the device API key generated on that server. A key that can access multiple remote vaults also requires a remote vault name or ID.

## Install the plugin

1. Open the requested folder as a vault in Obsidian. If needed, use **Open another vault → Open folder as vault**. Confirm the folder using `obsidian vault=<local-name> vault info=path` or the Obsidian vault switcher. Find the vault's configuration folder, normally `.obsidian`.
2. Download `manifest.json`, `main.js`, and `styles.css` from [GitHub Releases](https://github.com/laoshu133/obsidian-sync-hub/releases/latest/download/). Stage all three files in a temporary directory before copying them. Check that the manifest ID is `obsidian-sync-hub`.
3. Copy the three files into `<local-vault>/.obsidian/plugins/obsidian-sync-hub/`, using the configured folder if it differs from `.obsidian`. Keep any existing `data.json` in place. Run `obsidian vault=<local-name> plugin:enable id=obsidian-sync-hub` for a new installation or `obsidian vault=<local-name> plugin:reload id=obsidian-sync-hub` for an already enabled plugin. If Obsidian has not discovered a new installation, reload the vault and try again. These actions are also available in Obsidian's **Community plugins** settings by enabling or toggling the plugin.

## Connect a vault

1. Make a `GET /api/v1/vaults` request to the server with the `Authorization: Bearer <device-key>` header. Match the requested remote vault and use its `id`. If the key can access multiple vaults and the target is unspecified, ask the user to choose. Keep the key out of terminal output, logs, and version control.
2. In the plugin directory, write `connection.json` with the server URL, key, and selected ID. Use an owner-only file on systems that support filesystem permissions. This template shows the format.

   ```json
   {
     "serverUrl": "https://your-sync-server.example",
     "apiKey": "your-device-key",
     "vaultId": "id-from-vault-discovery"
   }
   ```

3. Run `obsidian vault=<local-name> command id=obsidian-sync-hub:apply-connection-file` or choose **Obsidian Sync Hub → Apply connection from file** in the command palette. The plugin validates the key and vault, then removes `connection.json` on success. When opening a new connection to an existing remote vault, the plugin keeps both versions of conflicting files. If the command fails, check the sync log and remove the temporary connection file when you finish troubleshooting.
4. Open **Obsidian Sync Hub → Open sync log** (`obsidian vault=<local-name> command id=obsidian-sync-hub:open-sync-log`). Check for the selected vault in the connection entry and wait for **Sync completed**. An empty remote vault can take time to receive the local files. Check the remote vault for the expected files before reporting success.
