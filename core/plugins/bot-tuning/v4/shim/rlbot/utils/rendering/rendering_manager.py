"""RLBot v4's renderer, drawing nothing: a hub match shows no bot drawings. Every call is taken and ignored, colours
are returned so chained calls go on."""


class RenderingManager:
    def __getattr__(self, name):
        if name.startswith("__"):
            raise AttributeError(name)

        def call(*args, **kwargs):
            return self

        return call

    def is_rendering(self):
        return False
