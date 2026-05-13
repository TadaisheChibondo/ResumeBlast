from django.urls import path
from .views import BulkEmailSenderView
from .views import BulkEmailSenderView, GenerateEmailDraftView

urlpatterns = [
    path('send-bulk/', BulkEmailSenderView.as_view(), name='send_bulk_email'),
    path('draft-ai/', GenerateEmailDraftView.as_view(), name='draft_ai_email'), # <-- Route it
]