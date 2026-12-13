# DEERMA X90 Ultra

[Русский](#русский)

This experimental profile targets `deerma.vacuum.a2505`. It builds on [Sharkboy-j’s contribution](https://github.com/tbhworld/BlankClean/pull/3). The integrated build has been tested with simulated devices and maps. Hardware verification is still pending.

1. Connect the computer and robot to the same local network. Choose **Xiaomi Home** to sign in by QR and select the robot. With an IP address and miIO token alone, local controls work without a cloud session.
2. Enable map access to load the current floor from Xiaomi Home. Check the dock location, room names and orientation against the phone app before starting a room or zone clean. While cleaning, BlankClean requests a map about every five seconds, even on other tabs. The cloud may return an older position.
3. Open **Dock** to inspect the tanks, bag and tray. **Service** in advanced controls shows schedules, quiet hours, floors and consumables. Some options depend on firmware and on the readings the robot returns.

For an initial check, open the panels without confirming actions. If the floor, boundaries or position look wrong, leave the robot stationary and report the firmware version, OS and affected view. Keep maps, addresses and account information private.

## Русский

Экспериментальный профиль для `deerma.vacuum.a2505` основан на [разработке Sharkboy-j](https://github.com/tbhworld/BlankClean/pull/3). Объединённую сборку проверили на симуляторе и тестовых картах. Проверка на настоящем X90 Ultra ещё предстоит.

1. Компьютер и робот должны быть в одной локальной сети. Выберите **Xiaomi Home**, отсканируйте QR-код и выберите робота. Подключение по IP и токену miIO позволяет управлять роботом локально без входа в облако.
2. Разрешите загрузку карты из Xiaomi Home. Перед уборкой комнат или зоны сверьте этаж, расположение станции и ориентацию карты с приложением на телефоне. Во время уборки BlankClean запрашивает карту примерно каждые пять секунд, в том числе на других вкладках. Координаты в облаке могут обновляться с задержкой.
3. В разделе **Станция** можно посмотреть состояние баков, мешка и поддона. В разделе **Расширенное управление → Сервис** доступны расписание, тихие часы, этажи и ресурс расходников. Набор функций зависит от прошивки и показаний робота.

Для первой проверки достаточно открыть панели без подтверждения действий. Если этаж, границы или позиция отображаются неверно, не запускайте уборку. В сообщении об ошибке укажите версию прошивки, ОС и название экрана. Не публикуйте карту, адреса и данные аккаунта.
