"""RLBot v4's config objects, as far as a bot uses them: create_agent_configurations adds values with defaults, the
bot's own .cfg can set them, load_config reads them."""

import configparser


class ConfigValue:
    def __init__(self, value_type=str, default=None, description=""):
        self.value_type = value_type
        self.default = default
        self.description = description
        self.value = None

    def get(self):
        v = self.default if self.value is None else self.value
        if v is None:
            return None
        if self.value_type is bool and isinstance(v, str):
            return v.strip().lower() in ("1", "true", "yes", "on")
        try:
            return self.value_type(v)
        except (TypeError, ValueError):
            return v


class ConfigHeader:
    def __init__(self):
        self.values = {}

    def add_value(self, name, value_type=str, default=None, description=""):
        self.values[name] = ConfigValue(value_type, default, description)
        return self

    def set_value(self, name, value):
        self.values.setdefault(name, ConfigValue()).value = value
        return self

    def get(self, name, default=None):
        cv = self.values.get(name)
        return default if cv is None else cv.get()

    def getint(self, name, default=None):
        v = self.get(name, default)
        return None if v is None else int(v)

    def getfloat(self, name, default=None):
        v = self.get(name, default)
        return None if v is None else float(v)

    def getboolean(self, name, default=None):
        v = self.get(name, default)
        if isinstance(v, str):
            return v.strip().lower() in ("1", "true", "yes", "on")
        return default if v is None else bool(v)

    def __getitem__(self, name):
        return self.get(name)


class ConfigObject:
    def __init__(self):
        self.headers = {}

    def add_header_name(self, name, is_indexed=False):
        return self.headers.setdefault(name, ConfigHeader())

    def add_header(self, name, header):
        self.headers[name] = header
        return header

    def get_header(self, name):
        return self.headers.setdefault(name, ConfigHeader())

    def __getitem__(self, name):
        return self.get_header(name)

    def get(self, section, option):
        return self.get_header(section).get(option)

    def getint(self, section, option):
        return self.get_header(section).getint(option)

    def getfloat(self, section, option):
        return self.get_header(section).getfloat(option)

    def getboolean(self, section, option):
        return self.get_header(section).getboolean(option)

    def read_cfg(self, path):
        """the values of a bot's .cfg file, over the defaults"""
        cp = configparser.RawConfigParser()
        cp.optionxform = str  # v4 kept the names as written
        cp.read(path, encoding="utf-8")
        for section in cp.sections():
            h = self.get_header(section)
            for k, v in cp.items(section):
                h.set_value(k, v)
        return self
