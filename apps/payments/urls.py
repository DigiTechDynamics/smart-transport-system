from django.urls import path
from . import views

urlpatterns = [
    path('',                          views.PaymentListView.as_view(),    name='payment-list'),
    path('webhook/',                  views.PaymentWebhookView.as_view(), name='payment-webhook'),
    path('<str:reference>/',          views.PaymentStatusView.as_view(),  name='payment-status'),
]
