<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/hero-dark-ru.png"><img src="docs/art/hero-light-ru.png" width="100%" alt="BlankClean — управление роботами-пылесосами Xiaomi, Dreamehome (бета) и Roborock (бета) с компьютера"></picture>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/tbhworld/BlankClean?label=release&amp;style=flat&amp;labelColor=303b4b&amp;color=2272d5"></a>  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="downloads" src="https://img.shields.io/github/downloads/tbhworld/BlankClean/total?label=downloads&amp;style=flat&amp;labelColor=303b4b&amp;color=187990"></a>  <a href="https://github.com/tbhworld/BlankClean/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/tbhworld/BlankClean?label=stars&amp;style=flat&amp;labelColor=303b4b&amp;color=966716"></a>  <a href="https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml"><img alt="build" src="https://img.shields.io/github/actions/workflow/status/tbhworld/BlankClean/desktop.yml?label=build&amp;style=flat&amp;labelColor=303b4b&amp;color=238458"></a>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean-macOS-arm64.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/mac-dark.png"><img src="docs/art/mac-light.png" width="31.3%" alt="Скачать для macOS · Apple silicon"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean_1.3.0_x64-setup.exe"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/win-dark.png"><img src="docs/art/win-light.png" width="31.3%" alt="Скачать для Windows · x64"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean_1.3.0_amd64.AppImage"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/linux-dark.png"><img src="docs/art/linux-light.png" width="31.3%" alt="Скачать для Linux · AppImage"></picture></a>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> &nbsp; · &nbsp; <a href="https://tbhworld.github.io/BlankClean/ru/">Сайт проекта</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/latest">Все версии</a> &nbsp; · &nbsp; <a href="#подключение">Подключение</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/issues/new">Сообщить об ошибке</a>
</p>

## [BlankClean v1.3 — Roborock & Dreame Expansion](https://github.com/tbhworld/BlankClean/releases/tag/v1.3.0)

**Roborock (бета).** Откройте **Подключить → Roborock**, войдите по коду из письма и выберите робота. В разделе **Аналитика → История** можно импортировать до 20 последних уборок. На совместимых моделях V1 можно переключать этажи, выбирать комнаты и добавлять запретные зоны и виртуальные стены. [Посмотреть пример на тестовой карте](docs/roborock-zones-ru.png)

**Dreamehome (бета).** Каталог вырос с 8 до 37 профилей. К семейству L50s Pro Ultra добавились L10 Ultra, L10s Ultra, L40 Ultra и X40 Ultra. У одной модели может быть несколько региональных вариантов. [Интерфейс на примере L50s Pro Ultra](docs/dreame-l50s-ru.png)

**Кольца активности.** Если во время уборки прервалась связь, BlankClean может засчитать завершённую уборку по данным робота. Приложение также проверяет старые записи с пропусками.

Новые функции Roborock и профили Dreamehome проверены на симуляторе. Возможности зависят от модели и прошивки.

## Что умеет BlankClean

<p align="center">
  <a href="docs/overview-ru.png"><img width="48.5%" src="docs/overview-ru.png" alt="Управление роботом"></a>&nbsp; <a href="docs/map-ru.png"><img width="48.5%" src="docs/map-ru.png" alt="Карта квартиры"></a>
</p>

**Управление по Wi-Fi.** Найдите робота в домашней сети, проверьте заряд и выберите комнаты. Если включён автовход, BlankClean попробует найти сохранённого робота даже после смены IP-адреса.

**Карта и маршруты.** Вращайте 3D-план, смотрите повтор уборки и проверяйте, где робот проехал несколько раз. Для свежей карты нужна совместимая модель и вход в Xiaomi Home, Dreamehome или Roborock. Сохранённый план доступен без облака.

**Возможности робота.** На экране «Обзор» откройте «Возможности». Можно узнать, какие команды доступны по профилю, какие показания пришли от пылесоса и для чего требуется облако.

## [Что нового в v1.1](https://github.com/tbhworld/BlankClean/releases/tag/v1.1.0)

<p align="center">
  <a href="docs/activity-ru.png"><img width="48.5%" src="docs/activity-ru.png" alt="Недельные цели и календарь уборок"></a>&nbsp; <a href="docs/health-ru.png"><img width="48.5%" src="docs/health-ru.png" alt="Паспорт здоровья робота"></a>
</p>

- **Аналитика → Активность.** Задайте цели на неделю, выберите день в календаре и сохраните итоги месяца в PNG. В отчёт входят общие цифры без карты и названий комнат.
- **Аналитика → Здоровье.** Сравнивайте расход заряда и следите за ресурсом щёток, фильтра и салфеток. Если робот передаёт остаток в часах, приложение сможет оценить дату замены по истории уборок.
- **Карта → Разбор карты.** Сравнивайте маршруты, смотрите частоту проходов за период до 30 дней, отмечайте мебель и привязывайте комнаты. Пробел означает, что проход не записан.
- **Настройки → Основные.** Включите предупреждения о возможном застревании и низком ресурсе деталей. Напоминание проверить пылесборник срабатывает после выбранного числа уборок.
- **Настройки → Конфиденциальность.** Режим «Только локальная сеть» завершает сеансы Dreamehome и Roborock, блокирует вход в облако и запросы карт для всех роботов. Счётчик показывает число облачных запросов с запуска приложения.

## Подключение

**Roborock** · [Вход по коду из письма](docs/roborock.md#русский). Для подключения нужен интернет. На совместимых Q7 и Q10 с протоколом B01 доступны облачное управление и история уборок. Карты поддерживают только модели V1.

**Dreamehome** · [Вход и выбор робота](docs/dreamehome.md#русский)

**Локальное подключение и Xiaomi Home**

1. Подключите настроенного робота и компьютер к одной домашней сети. Если система запросит доступ к локальной сети, разрешите его для BlankClean.
2. Нажмите **Подключить → Рядом** и выберите устройство. Если роутер блокирует поиск, откройте **IP и токен**.
3. Для локального управления без входа в Xiaomi Home введите токен miIO из 32 шестнадцатеричных символов. Автопоиск определяет только адрес робота. На совместимых моделях также можно войти по QR-коду на вкладке **Xiaomi Home**.
4. Сохраните подключение и включите **Автовход при запуске**, чтобы восстановить связь после перезапуска. Команды уборки автоматически не повторяются.

В режиме **Демо** можно всё посмотреть без робота. Чтобы сменить язык, нажмите **значок монитора → Язык интерфейса**. Если смена языка может прервать временное подключение или текущую задачу, выбор применится при следующем запуске.

<details>
<summary><strong>Скачать и установить</strong></summary>

| Система | Пакет | Где хранится подключение |
| --- | --- | --- |
| macOS 14+ · Apple silicon | [ZIP](https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean-macOS-arm64.zip) | Связка ключей |
| Windows x64 · WebView2 | [EXE](https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean_1.3.0_x64-setup.exe) или [MSI](https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean_1.3.0_x64_en-US.msi) | Диспетчер учётных данных |
| Linux x86-64 | [AppImage](https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean_1.3.0_amd64.AppImage), [DEB](https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean_1.3.0_amd64.deb) или [RPM](https://github.com/tbhworld/BlankClean/releases/download/v1.3.0/BlankClean-1.3.0-1.x86_64.rpm) | Secret Service |

Версия для Mac подписана локально без нотариализации Apple. Установщики для Windows без подписи издателя. В Linux для сохранения входа разблокируйте Secret Service. Если хранилище недоступно, подключение работает в текущем сеансе.

Для проверки целостности скачанного пакета сравните его хеш SHA-256 со значением из файла `SHA256SUMS` на [странице релиза](https://github.com/tbhworld/BlankClean/releases/latest). Счётчик учитывает скачивания всех файлов релизов, включая `SHA256SUMS`. Один человек может скачать несколько файлов.

</details>

<details>
<summary><strong>Совместимые модели и работа без облака</strong></summary>

В каталоге 1.3 есть 173 локальных профиля и 37 экспериментальных профилей Dreamehome для вариантов L10 Ultra, L10s Ultra, L40 Ultra, L50s Pro Ultra и X40 Ultra. Набор функций зависит от модели, прошивки и локального протокола. На настоящем S40 Pro с Mac проверено обнаружение и чтение состояния. Сборки для Windows и Linux прошли тесты с имитатором. На скриншотах показаны демоданные.

Для уборки по комнатам через Dreamehome и Roborock нужна карта с комнатами. При локальном подключении достаточно списка комнат от робота. Чтобы отключить загрузку карты из облака, откройте **Подключение** и выключите загрузку карты своего сервиса. Настройки самого робота при этом сохраняются. Откройте **Карта → План на Mac** или **План на компьютере**, чтобы импортировать снимок экрана или сохранить карту. BlankClean также может взять план из записанного маршрута. На статичном плане выделение зон отключено.

Меню в строке состояния, виджет, голосовое управление и «Быстрые команды» доступны только в macOS. Пульт экспериментальный. Держите робота в поле зрения и проверяйте его остановку.

</details>

<details>
<summary><strong>Конфиденциальность и отчёты об ошибках</strong></summary>

Для уведомлений оставьте приложение открытым и разрешите уведомления в системе. Окно можно свернуть.

Для статистики используются последние 250 записей на компьютере. BlankClean учитывает завершённые уборки с пропусками связи по счётчикам площади и времени робота. Для старых записей с пропусками приложение сверяет длительность записи со временем уборки на роботе. Экономия времени зависит от заданной скорости ручной уборки. Запись маршрутов включается отдельно. Она сохраняет до 20 карт. Их можно удалить в истории. Для удаления отдельной копии откройте локальный план. После удаления подключения сводки, сценарии и планы остаются на компьютере.

Проверяйте отчёт перед отправкой. Не публикуйте токены, QR-коды, адреса, планы квартиры или личные журналы.

</details>

## Разработка

[Сборка из исходников](docs/build.md) · [Проверки](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) · [Лицензии сторонних компонентов](licenses/)

BlankClean — независимый проект, не связанный с Xiaomi или Dreame. В приложении использованы Rust, Tauri, Swift, Python, Three.js, открытые профили [MIoT](https://miot-spec.org/miot-spec-v2/instances?status=all) и код [ha-xiaomi-vacuum](https://github.com/roquerodrigo/ha-xiaomi-vacuum) и [xiaomi-vacuum-sdk](https://github.com/roquerodrigo/xiaomi-vacuum-sdk).

[Лицензия MIT](LICENSE) · [Как помочь](CONTRIBUTING.md#как-помочь-проекту) · [Правила поведения](CODE_OF_CONDUCT.md) · [Безопасность](SECURITY.md#безопасность) · [Доступность](ACCESSIBILITY.md#доступность)

В основе подключения Dreamehome лежит [dreame-vacuum](https://github.com/Tasshack/dreame-vacuum) от Tasshack. Для MQTT используется [Eclipse Paho](https://github.com/eclipse-paho/paho.mqtt.python).

Для Roborock используется [python-roborock](https://github.com/Python-roborock/python-roborock). [Лицензии зависимостей](licenses/roborock-dependencies.txt).
