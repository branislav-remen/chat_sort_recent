import importlib.util
import logging
import os
import traceback

from helpers.api import ApiHandler, Response

_ct_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "helpers", "chat_times.py")
_ct_spec = importlib.util.spec_from_file_location("chat_sort_recent_ct", _ct_path)
_ct = importlib.util.module_from_spec(_ct_spec)
_ct_spec.loader.exec_module(_ct)

logger = logging.getLogger(__name__)


class GetLastInputTimes(ApiHandler):
    async def process(self, input, request):
        try:
            times = _ct.load_times()
            return {"ok": True, "times": times}
        except Exception as e:
            logger.error(f"[chat_sort_recent] Error in get_last_input_times: {e}")
            logger.error(traceback.format_exc())
            return Response(f"Internal error: {str(e)}", 500)
