import logging
import traceback

from helpers.api import ApiHandler, Response
from usr.plugins.chat_sort_recent.helpers.chat_times import save_time

logger = logging.getLogger(__name__)


class UpdateLastInput(ApiHandler):
    async def process(self, input, request):
        try:
            chat_id = input.get("chat_id", "")
            if not chat_id:
                return Response("Missing chat_id", 400)
            save_time(chat_id)
            return {"ok": True}
        except Exception as e:
            logger.error(f"[chat_sort_recent] Error in update_last_input: {e}")
            logger.error(traceback.format_exc())
            return Response(f"Internal error: {str(e)}", 500)
