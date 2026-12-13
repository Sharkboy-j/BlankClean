# DEERMA X90 Ultra

[Русский](#русский)

This experimental profile targets `deerma.vacuum.a2505`. It builds on [Sharkboy-j’s contribution](https://github.com/tbhworld/BlankClean/pull/3). The integrated build has been tested with simulated devices and maps. Hardware verification is still pending.

1. Connect the computer and robot to the same local network. Choose **Xiaomi Home** to sign in by QR and select the robot. With an IP address and miIO token alone, local controls work without a cloud session.
2. Enable map access to load the current floor from Xiaomi Home. Check the dock location, room names and orientation against the phone app before starting a room or zone clean. While cleaning, BlankClean requests a map about every five seconds, even on other tabs. The cloud may return an older position.
3. Open **Dock** to inspect the tanks, bag and tray. **Service** in advanced controls shows schedules, quiet hours, floors and consumables. Some options depend on firmware and on the readings the robot returns.

**Map → Markings** shows layers reported by the robot, including carpets, thresholds, virtual walls, no-go and no-mop zones. Changes stay in the editor until you confirm **Save to robot**. Saving replaces the entire selected layer. BlankClean checks it against a fresh map first. After a write, verify the result in Xiaomi Home before cleaning.

Select **Zone** and draw up to five rectangles in sequence. The undo button removes the most recent one. While cleaning, the 3D view can highlight the rooms or zones reported by the robot. Choose m² or ft² in general settings.

In **Service**, edit schedules, change room types, merge adjoining rooms or split a room by marking two ends of a line. Check the floor and names before confirming changes. Deletion and replacement can permanently remove maps. The saved floor list comes from the robot, even when no current map loads. With Xiaomi Home maps enabled, choose a saved floor to reload it. If the robot has no saved maps, use **Tasks → Quick mapping**. A local plan cannot be uploaded.

With Xiaomi Home linked, request messages and firmware information. Map access also enables cleaning history and floor previews without switching floors. Install firmware and manage sharing in Xiaomi Home. The robot downloads voice packs and sends diagnostic logs directly to the manufacturer, only after confirmation. Local network only mode blocks both requests. These additions still need hardware verification.

For an initial check, open the panels without confirming actions. If the floor, boundaries or position look wrong, leave the robot stationary and report the firmware version, OS and affected view. Keep maps, addresses and account information private.

## Русский

Экспериментальный профиль для `deerma.vacuum.a2505` основан на [разработке Sharkboy-j](https://github.com/tbhworld/BlankClean/pull/3). Объединённую сборку проверили на симуляторе и тестовых картах. Проверка на настоящем X90 Ultra ещё предстоит.

1. Компьютер и робот должны быть в одной локальной сети. Выберите **Xiaomi Home**, отсканируйте QR-код и выберите робота. Подключение по IP и токену miIO позволяет управлять роботом локально без входа в облако.
2. Разрешите загрузку карты из Xiaomi Home. Перед уборкой комнат или зоны сверьте этаж, расположение станции и ориентацию карты с приложением на телефоне. Во время уборки BlankClean запрашивает карту примерно каждые пять секунд, в том числе на других вкладках. Координаты в облаке могут обновляться с задержкой.
3. В разделе **Станция** можно посмотреть состояние баков, мешка и поддона. В разделе **Расширенное управление → Сервис** доступны расписание, тихие часы, этажи и ресурс расходников. Набор функций зависит от прошивки и показаний робота.

В разделе **Карта → Разметка** доступны слои, которые передал робот. Это могут быть ковры, пороги, виртуальные стены, запретные зоны и зоны без влажной уборки. Изменения остаются в редакторе до подтверждения **Сохранить на роботе**. При сохранении целиком заменяется выбранный слой. Перед записью BlankClean сверяет его со свежей картой. После записи проверьте результат в Xiaomi Home до запуска уборки.

В режиме **Зона** нарисуйте по очереди до пяти прямоугольников. Кнопка отмены убирает последний. Во время уборки 3D-карта выделяет комнаты или зоны, если робот передаёт их координаты или номера. В общих настройках можно выбрать м² или ft².

В разделе **Сервис** можно изменить расписание и тип комнаты, объединить смежные комнаты или разделить комнату, отметив два конца линии. Сверяйте этаж и названия перед подтверждением. Удаление и замена карт необратимы. Список сохранённых этажей читается с робота даже без текущей карты. Для повторной загрузки этажа включите карты Xiaomi Home и выберите сохранённый этаж. Если список пуст, откройте **Задания → Быстро построить карту**. Загрузить локальный план в робот нельзя.

После входа в Xiaomi Home можно запросить сообщения робота и проверить наличие прошивки. При включённой загрузке карт также доступны история уборок и просмотр этажей без переключения. Для установки прошивки и общего доступа используйте Xiaomi Home. Робот сам загружает голосовые пакеты и отправляет диагностические журналы производителю после подтверждения. Режим «Только локальная сеть» блокирует обе команды. Новые функции требуют проверки на реальном устройстве.

Для первой проверки достаточно открыть панели без подтверждения действий. Если этаж, границы или позиция отображаются неверно, не запускайте уборку. В сообщении об ошибке укажите версию прошивки, ОС и название экрана. Не публикуйте карту, адреса и данные аккаунта.
