// Les mêmes commandes que ia.js, pour Windows : PowerShell, celui de Windows 10 et 11 (version 5.1) ou plus récent.
export const WINDOWS = /^Win/i.test(globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || "");
const OU = "Ouvre l’app PowerShell, colle, puis appuie sur Entrée.";
const COMMANDES = {
  claude: (u, c) => `claude mcp remove taskk --scope user 2>$null; claude mcp add --transport http --scope user taskk ${u} --header "Authorization: Bearer ${c}"`,
  codex: (u, c) => `& { $f = "$HOME\\.codex\\config.toml"; New-Item -ItemType Directory -Force "$HOME\\.codex" | Out-Null; if (Get-Command codex -ErrorAction SilentlyContinue) { codex mcp remove taskk 2>$null | Out-Null }; if ((Test-Path $f) -and (Select-String -Path $f -Pattern '^ *\\[mcp_servers\\.taskk' -Quiet)) { "Taskk est déjà dans $f : enlève ce bloc, puis recommence." } else { Add-Content -ErrorAction Stop $f '', '[mcp_servers.taskk]', 'url = "${u}"', 'http_headers = { "Authorization" = "Bearer ${c}" }'; "C'est fait." } }`,
  // Ajoute Taskk à la configuration de Cursor sans toucher au reste ; un fichier illisible n'est pas écrasé (Stop arrête tout le bloc).
  cursor: (u, c) => `& { $ErrorActionPreference = 'Stop'; $f = "$HOME\\.cursor\\mcp.json"; New-Item -ItemType Directory -Force "$HOME\\.cursor" | Out-Null; $d = $null; if (Test-Path $f) { $d = Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json }; if (!$d) { $d = [pscustomobject]@{} }; if (!$d.mcpServers) { $d | Add-Member mcpServers ([pscustomobject]@{}) -Force }; $d.mcpServers | Add-Member taskk ([pscustomobject]@{ url = '${u}'; headers = @{ Authorization = 'Bearer ${c}' } }) -Force; [IO.File]::WriteAllText($f, ($d | ConvertTo-Json -Depth 50)); "C'est fait." }`,
};
// La fiche d'une IA (ia.js) : sur Windows, sa commande et l'endroit où la coller ; ailleurs, telle quelle.
export const pourCetOrdinateur = (ia, choix, windows = WINDOWS) => (!windows || !COMMANDES[choix] ? ia : { ...ia, blocs: (u, c) => [["Commande", COMMANDES[choix](u, c)]], etapes: [ia.etapes[0], OU, ia.etapes[2]] });
