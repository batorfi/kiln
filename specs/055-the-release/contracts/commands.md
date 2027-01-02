# Commands and addresses

| Command | Does | Kind (r68) |
|---|---|---|
| `kiln`, `kiln help [word\|all]` | One screen; the commands for a word; all | reads |
| `kiln --version` | `kiln 0.1.1 (5952cf7, installed)` | reads |
| `kiln update [--to <version>] [--file <package>] [--yes]` | Shows, asks, updates | for the person |
| `kiln update --look` | Shows, and changes nothing | reads |
| `kiln update --back [--yes]` | The version before | for the person |
| `kiln update --weekly on\|off` | The weekly look | for the person |
| `kiln demo [--yes] [--file <package>] [--remove]` | Says its size, fetches after a yes, opens | needs a terminal, or `--yes` |
| `kiln uninstall [--yes]` | Removes the program | for the person |

Codes at the end: 0 done, 1 not done, 2 a wrong word.

| Address | Does |
|---|---|
| `GET /door/version` | This version, the one before, the setting |
| `POST /door/version/look` | Asks GitHub |
| `POST /door/version/update`, `/back`, `/weekly` | With the word that the page got at the look |
| `GET /door/version/doing` | How far it is |
| `GET /credit` of a factory, `GET /setup/credit` | What is left, for the hosts that the factory pays. The process of the factory asks, because its key is the one that pays |

`install.sh` takes `--file <package>` and `--to <version>`. It asks nothing: it says what it does and does it.

For us: `npm run release -- make|try|publish <version>`, `npm run release -- demo`.
