<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/hero-dark-en.png"><img src="docs/art/hero-light-en.png" width="100%" alt="BlankClean — Desktop control for Xiaomi, Dreamehome (beta), MOVAhome (beta) and Roborock (beta) robot vacuums"></picture>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/tbhworld/BlankClean?label=release&amp;style=flat&amp;labelColor=303b4b&amp;color=2272d5"></a>  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="downloads" src="https://img.shields.io/github/downloads/tbhworld/BlankClean/total?label=downloads&amp;style=flat&amp;labelColor=303b4b&amp;color=187990"></a>  <a href="https://github.com/tbhworld/BlankClean/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/tbhworld/BlankClean?label=stars&amp;style=flat&amp;labelColor=303b4b&amp;color=966716"></a>  <a href="https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml"><img alt="build" src="https://img.shields.io/github/actions/workflow/status/tbhworld/BlankClean/desktop.yml?label=build&amp;style=flat&amp;labelColor=303b4b&amp;color=238458"></a>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean-macOS-arm64.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/mac-dark.png"><img src="docs/art/mac-light.png" width="31.3%" alt="Download for macOS · Apple silicon"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_x64-setup.exe"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/win-dark.png"><img src="docs/art/win-light.png" width="31.3%" alt="Download for Windows · x64"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.4.3/BlankClean_1.4.3_amd64.AppImage"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/linux-dark.png"><img src="docs/art/linux-light.png" width="31.3%" alt="Download for Linux · AppImage"></picture></a>
</p>

<p align="center">
  <a href="README.ru.md"><strong>Русский</strong></a> &nbsp; · &nbsp; <a href="https://tbhworld.github.io/BlankClean/">Website</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/latest">All downloads</a> &nbsp; · &nbsp; <a href="#quick-start">Quick start</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/issues/new">Report an issue</a>
</p>

## [BlankClean 1.4.3 · MOVAhome, maps and updates](https://github.com/tbhworld/BlankClean/releases/tag/v1.4.3)

**Upgrading from 1.3 or earlier?** Download and install 1.4.3 manually once. BlankClean now checks GitHub at launch and every 30 minutes while open. Enable background downloads in **Settings → Updates** if you like. BlankClean verifies the package signature and asks before installing. [How updates work](docs/updates.md)

**MOVAhome and Dreamehome (beta).** Sign in to MOVAhome separately and choose your robot. The catalog adds 119 MOVA profiles and six Dreame D9 Max profiles. Choose the service that already lists your robot. The connection screen shows nearby robots and troubleshooting tips. You can give each robot a name.

**Maps and controls.** Rotate the 2D plan, follow your robot in 3D and draw a cleaning zone on supported maps. Resume a paused room job even if the room selection has cleared. BlankClean rechecks status after Stop. The L50s Pro Ultra and Complete get a more accurate robot and dock scale and experimental manual controls. [Features and limitations](docs/dreamehome.md)

## Inside BlankClean

<p align="center">
  <a href="docs/overview.png"><img width="48.5%" src="docs/overview.png" alt="Cleaning controls"></a>&nbsp; <a href="docs/map.png"><img width="48.5%" src="docs/map.png" alt="3D floor plan"></a>
</p>

**Local control.** Discover your robot over Wi-Fi, check its charge and select rooms. With auto-connect enabled, BlankClean can find a saved robot even after its IP address changes.

**Maps and routes.** Rotate the 3D floor plan, replay a cleaning run or see which areas got the most passes. Live maps require a compatible model and a Xiaomi Home, Dreamehome, MOVAhome or Roborock session. A saved plan stays available offline for reference.

**Robot features.** Open **Overview → Features** to see commands listed for the model, readings received from your robot and which features need cloud access.

## [What's new in v1.1](https://github.com/tbhworld/BlankClean/releases/tag/v1.1.0)

<p align="center">
  <a href="docs/activity.png"><img width="48.5%" src="docs/activity.png" alt="Weekly goals and cleaning calendar"></a>&nbsp; <a href="docs/health.png"><img width="48.5%" src="docs/health.png" alt="Robot health and supply life"></a>
</p>

- **Insights → Activity.** Set weekly goals, pick a date in the calendar and export a monthly PNG with totals only. Maps and room names stay out of the report.
- **Insights → Health.** Compare battery use and check brush, filter and mop life. When the robot reports remaining hours, the app can estimate replacement dates from past runs.
- **Map → Map insights.** Compare routes, see pass frequency over up to 30 days, place furniture and link rooms. Gaps show where the app has no recorded pass.
- **Settings → General.** Enable warnings about possible stalls and low supply life. Choose how many observed runs should trigger a dustbin reminder.
- **Settings → Privacy.** Local only mode ends Dreamehome, MOVAhome and Roborock sessions and blocks cloud sign-in, map requests and update checks. The counter shows cloud requests since launch.

## Quick start

**Roborock** · [Sign in with an email code](docs/roborock.md). Sign-in requires internet access. Compatible B01 variants in the Q7 and Q10 families support cloud controls and cleaning history. Maps require V1.

**Dreamehome / MOVAhome** · [Sign in and select a robot](docs/dreamehome.md)

**Local control and Xiaomi Home**

1. Connect your configured robot and computer to the same home network. Allow local network access if prompted.
2. Open **Connect** and select a nearby robot. If discovery is blocked, choose **Connect manually · IP and token**.
3. For local control without a Xiaomi Home account, enter your robot’s 32-character hexadecimal miIO token. Discovery finds the address only. You can also sign in by QR under **Xiaomi Home** on supported devices.
4. Save the connection and turn on **Connect automatically at launch** to reconnect after a restart. BlankClean never repeats a cleaning command automatically.

Try **Demo** without connecting a robot. To change the language, select the **monitor icon → Language**. If switching would interrupt a temporary connection or a task, the change takes effect at next launch.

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
<summary><strong>Compatibility and offline use</strong></summary>

The 1.4.3 catalog lists 173 local profiles, 43 Dreamehome profiles and 119 MOVA profiles. A model can have multiple regional codes. New cloud features were tested with simulated devices. Features depend on model, firmware and local protocol support. Physical hardware checks covered discovery and status on an S40 Pro with macOS. Windows and Linux builds were tested with a simulator. The screenshots use demo data.

Dreamehome, MOVAhome and Roborock need a segmented map for room cleaning. Local connections can use room IDs supplied by the robot without a map. To stop map requests, open **Connection** and turn off the map switch for your provider. This leaves the robot’s own settings unchanged. Under **Map → Local plan**, import a screenshot or save the current map. BlankClean can also reuse the layout of a recorded run. Static plans are for viewing only.

Menu bar controls, the widget, voice commands and Shortcuts are macOS-specific. Remote control is experimental. Keep the robot in sight and verify that it stops.

</details>

<details>
<summary><strong>Privacy and troubleshooting</strong></summary>

To receive alerts, keep BlankClean open and allow notifications in system settings. You can minimize the window.

Activity uses the last 250 local records. BlankClean counts completed runs with gaps using the robot’s time and area counters. Older interrupted runs are estimates based on recorded duration and robot time. The time saved estimate uses your manual cleaning speed. Route recording is optional and retains up to 20 route maps. Delete them in **History**. Delete a separate saved plan in **Local plan**. Removing a saved connection leaves history, plans and presets in place.

Before sharing a diagnostic report, review it for personal details. Keep tokens, QR codes, network addresses, maps and personal logs out of public issues.

</details>

## Development

[Build from source](docs/build.md) · [Automated checks](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) · [Third-party notices](licenses/)

BlankClean is independent of Xiaomi, Dreame, MOVA and Roborock. Built with Rust, Tauri, Swift, Python and Three.js. Includes code adapted from [ha-xiaomi-vacuum](https://github.com/roquerodrigo/ha-xiaomi-vacuum) and [xiaomi-vacuum-sdk](https://github.com/roquerodrigo/xiaomi-vacuum-sdk) and uses [MIoT profiles](https://miot-spec.org/miot-spec-v2/instances?status=all).

[MIT license](LICENSE) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md)

Dreamehome and MOVAhome support is based on [dreame-vacuum](https://github.com/Tasshack/dreame-vacuum) by Tasshack and uses [Eclipse Paho](https://github.com/eclipse-paho/paho.mqtt.python) for MQTT.

Roborock support uses [python-roborock](https://github.com/Python-roborock/python-roborock). See the [dependency notices](licenses/roborock-dependencies.txt).
