import logging
import traceback

from helpers.api import ApiHandler, Response
from usr.plugins.chat_sort_recent.helpers.chat_times import load_times

logger = logging.getLogger(__name__)


class GetLastInputTimes(ApiHandler):
    async def process(self, input, request):
        try:
            times = load_times()
            return {"ok": True, "times": times}
        except Exception as e:
            logger.error(f"[chat_sort_recent] Error in get_last_input_times: {e}")
            logger.error(traceback.format_exc())
            return Response(f"Internal error: {str(e)}", 500)
