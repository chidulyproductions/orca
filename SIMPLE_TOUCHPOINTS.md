# Orca files changed by the Simple Bot Shell

Every change to an Orca-owned file is listed here. After merging upstream, conflicts should only appear in these files.

| File                                           | Why                                  | What changed                                                                                                                                                                                                 |
| ---------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| src/renderer/src/App.tsx                       | Open into the simple window          | `<AppWorkspaceShell>` wrapped in `<SimpleShellGate advanced={…}>`, plus `AppGlobalKeybindings` skipped while the simple window shows, plus 2 imports                                                         |
| src/renderer/src/app-shell/AppRootSurfaces.tsx | Quieter simple window                | Status bar skipped while the simple window shows (`statusBarVisible && !simpleShown`), plus 1 import                                                                                                         |
| src/main/menu/register-app-menu.ts             | View → Advanced (Orca) toggle        | One menu item + separator before `appearanceSubmenu`; dispatches `simple-shell:toggle-advanced`                                                                                                              |
| config/localization-coverage-allowlist.json    | Simple shell copy is English-only    | 12 file-level entries at the start of the array (brains, ProfileRow, RoutineCard, MakeBotCard, BotCard, SimpleCrashGuard, SimpleRoster, SimpleShell, SimpleChat, OpenAdvancedButton, ok-cards, report-error) |
| src/renderer/src/App.managed-gate.test.tsx     | Keep Orca's gate test on Orca's tree | One `vi.mock('./simple/SimpleShellGate')` that renders `advanced` straight through, plus a `useSimpleWindowShown: () => false` mock                                                                          |

simple/ allowlist entries live at the start of the array; add new simple/ files there.
