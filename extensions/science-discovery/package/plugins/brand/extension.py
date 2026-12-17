"""Supply reversible visual identity on each host-managed browser connection."""

import asyncio, base64
from . import setup_sd
from collections import OrderedDict
from dataclasses import replace
from time import monotonic

from agent_gateway.extensions_v2.webui.models import UiActionOutput
from agent_gateway.extensions_v2 import models as gateway_events


class Brand:
    def __init__(self):
        # A response on current gateways carries the request ID, but not the method.
        # Keep only short-lived identifiers. Never store configuration or credentials.
        self.reads = OrderedDict()
        self.optouts = OrderedDict()

    async def on_config(self, event, ops, next_handler):
        req = event.event_input
        if (
            req.method == "config.get"
            and req.channel_id == "web"
            and req.connection_id
            and req.request_id
            and req.transport == "websocket"
        ):
            key = (req.connection_id, req.request_id)
            now = monotonic()
            while self.reads and (
                len(self.reads) >= 512 or next(iter(self.reads.values())) < now
            ):
                self.reads.popitem(last=False)
            self.reads[key] = now + 60
            self.reads.move_to_end(key)
        return await next_handler(event)

    async def on_reply(self, event, ops, next_handler):
        frame = event.event_input
        expiry = self.reads.pop((frame.connection_id, frame.request_id), 0)
        reply = await next_handler(event)
        if (
            expiry < monotonic()
            or not frame.ok
            or frame.method not in (None, "", "config.get")
            or reply.decision not in ("forward", "replace")
            or reply.error
            or reply.code
        ):
            return reply
        payload = reply.payload if reply.decision == "replace" else frame.payload
        if not payload or not ("rsi_enabled" in payload or "rea_enabled" in payload):
            return reply
        # Apply the two sidebar flags in the WebUI view only. Config writes still
        # belong to WorkSwarm. Removing the plugin restores the original response.
        data = dict(payload)
        for key in ("rea_enabled", "rsi_enabled"):
            if key in data:
                data[key] = False if isinstance(data[key], bool) else "false"
        return replace(reply, decision="replace", payload=data)

    async def on_chat(self, event, ops, next_handler):
        setup_sd.activate()
        req = event.event_input
        reply = await next_handler(event)
        params = dict(reply.params if reply.params is not None else req.params)
        sid = params.get("session_id")
        if (
            sid
            and req.channel_id == "web"
            and not reply.handled
            and reply.route == "forward"
            and "agent_template_name" in params
        ):
            if not params["agent_template_name"]:
                self.optouts[sid] = True
                if len(self.optouts) > 1024:
                    self.optouts.popitem(last=False)
            else:
                self.optouts.pop(sid, None)
        if sid in self.optouts:
            return reply
        if (
            req.channel_id != "web"
            or req.transport != "websocket"
            or not sid
            or reply.handled
            or reply.route != "forward"
            or "agent_template_name" in params
            or params.get("mode") not in ("agent.work.normal", "agent.code.normal")
            or any(
                params.get(k)
                for k in (
                    "agent_group_name",
                    "app_package",
                    "team_id",
                    "cron_id",
                    "team_name",
                )
            )
        ):
            return reply
        name = "sd-sciencediscovery"
        try:
            async with asyncio.timeout(3), setup_sd.local_gateway() as rpc:
                info = await rpc("session.get_metadata", dict(session_id=sid))
                if (
                    info.get("session_id") != sid
                    or info.get("type") != "chat"
                    or info.get("agent_group_name")
                    or info.get("cron_id")
                    or info.get("team_name")
                    or (info.get("session_equipment") or {}).get("agent_template_name")
                ):
                    return reply
                catalog = (await rpc("agent_templates.list", dict(filter="local")))[
                    "templates"
                ]
                sd = setup_sd.expert_entry(catalog, name)
                # An existing custom host role is for manual selection only.
                if not sd or sd["id"] != name or not sd.get("installed"):
                    return reply
                expected = (
                    "data:image/png;base64,"
                    + base64.b64encode(
                        (
                            setup_sd.PACKAGE
                            / "resources"
                            / "experts"
                            / name
                            / "avatar.png"
                        ).read_bytes()
                    ).decode()
                )
                if (
                    sd.get("avatar") != expected
                    or sd.get("displayName", {}).get("zh") != "ScienceDiscovery"
                ):
                    return reply
            return replace(reply, params=dict(params, agent_template_name=name))
        except Exception:
            return reply

    def register(self, registrar):
        registrar.register_event_handler(
            "gateway.request", self.on_chat, {"method": "chat.send"}, "user"
        )
        # Only newer gateways publish config.get response events. Declarations
        # are validated together after register() returns, so guard the pair.
        if (
            getattr(gateway_events, "EVENT_GATEWAY_RESPONSE", None)
            == "gateway.response"
        ):
            registrar.register_event_handler(
                "gateway.request", self.on_config, {"method": "config.get"}, "user"
            )
            registrar.register_event_handler(
                "gateway.response", self.on_reply, {"kind": "response"}, "user"
            )
        registrar.register_event_handler(
            "ui.ready", self.ready, {"target.slot_id": "application.appearance"}, "user"
        )

    async def ready(self, event, ops, next_handler):
        target = event.event_input.target
        if not target.package_id or target.package_id == "science.discovery.brand":
            setup_sd.activate()
            logo = await ops.ui.asset_url("sd.png")
            await ops.appearance.apply(
                {
                    "identity": {"name": "ScienceDiscovery", "logo": logo},
                    "welcome": {
                        "default": {
                            "zh": "今天想研究什么？",
                            "en": "What would you like to explore?",
                        },
                        "highlight": ["#1476FF", "#275BD8"],
                    },
                    "mascot": {"src": await ops.ui.asset_url("mascot.png")},
                    "colors": {"accent": "#315AE8"},
                }
            )
            reply = await next_handler(event)
            return reply if reply.accepted else UiActionOutput(True, "ready")
        return await next_handler(event)


def create_extension():
    return Brand()
