<p align="center">
  <picture>
    <source media="(max-width: 700px)" srcset="docs/art/readme/cover-en-mobile.png">
    <img src="docs/art/readme/cover-en.png" width="100%" alt="BlankClean — Control your Xiaomi, Dreame, Roborock or MOVA robot vacuum on macOS, Windows or Linux.">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/tbhworld/BlankClean?label=release&amp;style=flat&amp;labelColor=303b4b&amp;color=2272d5"></a>&nbsp;<a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="downloads" src="https://img.shields.io/github/downloads/tbhworld/BlankClean/total?label=downloads&amp;style=flat&amp;labelColor=303b4b&amp;color=187990"></a>  <a href="https://github.com/tbhworld/BlankClean/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/tbhworld/BlankClean?label=stars&amp;style=flat&amp;labelColor=303b4b&amp;color=966716"></a>&nbsp;<a href="https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml"><img alt="build" src="https://img.shields.io/github/actions/workflow/status/tbhworld/BlankClean/desktop.yml?label=build&amp;style=flat&amp;labelColor=303b4b&amp;color=238458"></a>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean-macOS-arm64.zip"><picture><source media="(max-width: 700px) and (prefers-color-scheme: dark)" srcset="docs/art/readme/mac-dark-mobile.png"><source media="(max-width: 700px)" srcset="docs/art/readme/mac-light-mobile.png"><source media="(prefers-color-scheme: dark)" srcset="docs/art/mac-dark.png"><img src="docs/art/mac-light.png" width="31.3%" alt="Download for macOS · Apple silicon"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_x64-setup.exe"><picture><source media="(max-width: 700px) and (prefers-color-scheme: dark)" srcset="docs/art/readme/win-dark-mobile.png"><source media="(max-width: 700px)" srcset="docs/art/readme/win-light-mobile.png"><source media="(prefers-color-scheme: dark)" srcset="docs/art/win-dark.png"><img src="docs/art/win-light.png" width="31.3%" alt="Download for Windows · x64"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_amd64.AppImage"><picture><source media="(max-width: 700px) and (prefers-color-scheme: dark)" srcset="docs/art/readme/linux-dark-mobile.png"><source media="(max-width: 700px)" srcset="docs/art/readme/linux-light-mobile.png"><source media="(prefers-color-scheme: dark)" srcset="docs/art/linux-dark.png"><img src="docs/art/linux-light.png" width="31.3%" alt="Download for Linux · AppImage"></picture></a>
</p>

<p align="center">
  <a href="README.ru.md"><strong>Русский</strong></a> &nbsp; · &nbsp; <a href="https://tbhworld.github.io/BlankClean/">Website</a> &nbsp; · &nbsp; <a href="https://tbhworld.github.io/BlankClean/#models">Find&nbsp;my&nbsp;robot</a> &nbsp; · &nbsp; <a href="#quick-start">Quick&nbsp;start</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/latest">All&nbsp;downloads</a>
</p>

<p align="center">
  <picture>
    <source media="(max-width: 700px) and (prefers-color-scheme: dark)" srcset="docs/art/readme/metrics-en-dark-mobile.png">
    <source media="(max-width: 700px)" srcset="docs/art/readme/metrics-en-light-mobile.png">
    <source media="(prefers-color-scheme: dark)" srcset="docs/art/readme/metrics-en-dark.png">
    <img src="docs/art/readme/metrics-en-light.png" width="100%" alt="335 device profiles · 4 ecosystems · 3 desktop platforms · MIT license">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/art/readme/still-en.png">
    <img src="docs/art/readme/tour-en.gif" width="100%" alt="BlankClean demo showing the 3D floor plan rotating, a recorded route and a rectangular cleaning zone.">
  </picture>
</p>

<p align="center">
  Try <strong>Demo</strong> to explore the map without connecting a robot.
</p>

<p align="center">
  <picture>
    <source media="(max-width: 700px) and (prefers-color-scheme: dark)" srcset="docs/art/readme/features-en-dark-mobile.png">
    <source media="(max-width: 700px)" srcset="docs/art/readme/features-en-light-mobile.png">
    <source media="(prefers-color-scheme: dark)" srcset="docs/art/readme/features-en-dark.png">
    <img src="docs/art/readme/features-en-light.png" width="100%" alt="Rotate maps, select a cleaning zone, set weekly activity goals, connect locally over Wi-Fi, check brush and filter life, review signed updates and disable cloud access.">
  </picture>
</p>

<p align="center">
  <a href="docs/overview.png">Controls</a> &nbsp; · &nbsp; <a href="docs/art/readme/still-en.png">Map</a> &nbsp; · &nbsp; <a href="docs/activity.png">Activity</a> &nbsp; · &nbsp; <a href="docs/health.png">Robot&nbsp;health</a>
</p>

## Compatibility

[Search by robot name or model ID](https://tbhworld.github.io/BlankClean/#models). Choose the service that already lists your robot.

| Connection | Sign in with | What you can do |
| --- | --- | --- |
| **Xiaomi Home / miIO** | QR code or IP and token | Control the robot on your LAN, run diagnostics and select rooms on supported models |
| [**Dreamehome**](docs/dreamehome.md) · Beta | Region and Dreamehome account | View maps and clean rooms or zones. Manual driving is available on L50s Pro Ultra and Complete |
| [**MOVAhome**](docs/dreamehome.md) · Beta | Region and MOVAhome account | Control compatible robots, view maps and select rooms |
| [**Roborock**](docs/roborock.md) · Beta | Email code | Control cleaning and import history. Maps require V1 |

The catalog includes 173 local profiles, 43 Dreamehome profiles and 119 MOVA profiles. One model can have several regional codes. BlankClean checks Roborock compatibility after sign-in. Features vary by firmware.

## Quick start

1. [Download BlankClean for your system](https://github.com/tbhworld/BlankClean/releases/latest). If you’re upgrading from 1.3 or earlier, install the new version manually once.
2. Open **Connect**. For local control, connect both devices to the same Wi-Fi network. Select a nearby robot or enter its IP address manually. You’ll need its 32-character hexadecimal miIO token. For cloud sign-in, choose your service in the same window.
3. Keep the save option on to reconnect automatically. Open **Overview → Features** to see the commands available for your robot.

Use the monitor icon to change the language. **Local network only** disables cloud sign-in, cloud map requests and update checks.

## More details

<details>
<summary><strong>What’s new in 1.4.3</strong></summary>

**Upgrading from 1.3 or earlier?** Download and install 1.4.3 manually once. BlankClean now checks GitHub at launch and every 30 minutes while open. Enable background downloads in **Settings → Updates** if you like. BlankClean verifies the package signature and asks before installing. [How updates work](docs/updates.md)

**MOVAhome and Dreamehome (beta).** Sign in to MOVAhome separately and choose your robot. The catalog adds 119 MOVA profiles and six Dreame D9 Max profiles. Choose the service that already lists your robot. The connection screen shows nearby robots and troubleshooting tips. You can give each robot a name.

**Maps and controls.** Rotate the 2D plan, follow your robot in 3D and draw a cleaning zone on supported maps. Resume a paused room job even if the room selection has cleared. BlankClean rechecks status after Stop. The L50s Pro Ultra and Complete get a more accurate robot and dock scale and experimental manual controls. [Features and limitations](docs/dreamehome.md)

[Full release notes and downloads](https://github.com/tbhworld/BlankClean/releases/tag/v1.4.3)

</details>

<details>
<summary><strong>Downloads and system requirements</strong></summary>

| System | Package | Credential storage |
| --- | --- | --- |
| macOS 14+ · Apple silicon | [ZIP](https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean-macOS-arm64.zip) | Keychain |
| Windows x64 · WebView2 | [EXE](https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_x64-setup.exe) or [MSI](https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_x64_en-US.msi) | Credential Manager |
| Linux x86-64 | [AppImage](https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_amd64.AppImage), [DEB](https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_amd64.deb) or [RPM](https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean-1.4.3-1.x86_64.rpm) | Secret Service |

The macOS build has an ad hoc signature and is not notarized. Windows installers have no publisher signature. On Linux, unlock Secret Service to save credentials. If storage is unavailable, you can still connect for this session.

Use the SHA-256 values in `SHA256SUMS` on the [release page](https://github.com/tbhworld/BlankClean/releases/latest) to check your download. The counter includes every release asset, including `SHA256SUMS`. One person can account for several downloads.

</details>

<details>
<summary><strong>Activity, maintenance and alerts</strong></summary>

- **Insights → Activity.** Set weekly goals, pick a date in the calendar and export a monthly PNG with totals only. Maps and room names stay out of the report.
- **Insights → Health.** Compare battery use and check brush, filter and mop life. When the robot reports remaining hours, the app can estimate replacement dates from past runs.
- **Map → Map insights.** Compare routes, see pass frequency over up to 30 days, place furniture and link rooms. Gaps show where the app has no recorded pass.
- **Settings → General.** Enable warnings about possible stalls and low supply life. Choose how many observed runs should trigger a dustbin reminder.
- **Settings → Privacy.** Local only mode ends Dreamehome, MOVAhome and Roborock sessions and blocks cloud sign-in, map requests and update checks. The counter shows cloud requests since launch.

</details>

<details>
<summary><strong>Maps, offline use and testing</strong></summary>

New cloud features were tested with simulated devices. Features depend on model, firmware and local protocol support. Physical hardware checks covered discovery and status on an S40 Pro with macOS. Windows and Linux builds were tested with a simulator. The screenshots use demo data.

Dreamehome, MOVAhome and Roborock need a segmented map for room cleaning. Local connections can use room IDs supplied by the robot without a map. To stop map requests, open **Connection** and turn off the map switch for your provider. This leaves the robot’s own settings unchanged. Under **Map → Local plan**, import a screenshot or save the current map. BlankClean can also reuse the layout of a recorded run. Static plans are for viewing only.

Menu bar controls, the widget, voice commands and Shortcuts are macOS-specific. Remote control is experimental. Keep the robot in sight and verify that it stops.

</details>

<details>
<summary><strong>Privacy and troubleshooting</strong></summary>

To receive alerts, keep BlankClean open and allow notifications in system settings. You can minimize the window.

Activity uses the last 250 local records. BlankClean counts completed runs with gaps using the robot’s time and area counters. Older interrupted runs are estimates based on recorded duration and robot time. The time saved estimate uses your manual cleaning speed. Route recording is optional and retains up to 20 route maps. Delete them in **History**. Delete a separate saved plan in **Local plan**. Removing a saved connection leaves history, plans and presets in place.

Before sharing a diagnostic report, review it for personal details. Keep tokens, QR codes, network addresses, maps and personal logs out of public issues.

</details>

[Report an issue](https://github.com/tbhworld/BlankClean/issues/new) · [Discussions](https://github.com/tbhworld/BlankClean/discussions)

## Development

[Build from source](docs/build.md) · [Automated checks](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) · [Third-party notices](licenses/)

BlankClean is independent of Xiaomi, Dreame, MOVA and Roborock. Built with Rust, Tauri, Swift, Python and Three.js. Includes code adapted from [ha-xiaomi-vacuum](https://github.com/roquerodrigo/ha-xiaomi-vacuum) and [xiaomi-vacuum-sdk](https://github.com/roquerodrigo/xiaomi-vacuum-sdk) and uses [MIoT profiles](https://miot-spec.org/miot-spec-v2/instances?status=all).

[MIT license](LICENSE) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md)

Dreamehome and MOVAhome support is based on [dreame-vacuum](https://github.com/Tasshack/dreame-vacuum) by Tasshack and uses [Eclipse Paho](https://github.com/eclipse-paho/paho.mqtt.python) for MQTT.

Roborock support uses [python-roborock](https://github.com/Python-roborock/python-roborock). See the [dependency notices](licenses/roborock-dependencies.txt).
