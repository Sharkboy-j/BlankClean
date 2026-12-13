# Eufy cloud endpoints (same ones the Eufy Clean / eufy apps use)
HOME_API = "https://home-api.eufylife.com"
API = "https://api.eufylife.com"
AIOT_API = "https://aiot-clean-api-pr.eufylife.com"

LOGIN_CONFIGS = (
    # (url, client_id, client_secret, category) -- public app identifiers
    (f"{HOME_API}/v1/user/v2/email/login", "eufy-app", "8FHf22gaTKu7MZXqz5zytw", "Health"),
    (f"{HOME_API}/v1/user/email/login", "eufyhome-app", "GQCpr9dSp3uQpsOMgJ4xQ", "Home"),
)
URL_USER_INFO = f"{API}/v1/user/user_center_info"
URL_DEVICE_V2 = f"{API}/v1/device/v2"
URL_AIOT_DEVICES = f"{AIOT_API}/app/devicerelation/get_device_list"
URL_MQTT_INFO = f"{AIOT_API}/app/devicemanage/get_user_mqtt_info"
USER_AGENT = "EufyHome-Android-3.1.3-753"
MQTT_PORT = 8883
