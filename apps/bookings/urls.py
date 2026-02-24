from django.urls import path
from . import views

urlpatterns = [
    path('',               views.BookingListView.as_view(),    name='booking-list'),
    path('lock/',          views.SeatLockView.as_view(),       name='seat-lock'),
    path('create/',        views.BookingCreateView.as_view(),  name='booking-create'),
    path('<uuid:pk>/',     views.BookingDetailView.as_view(),  name='booking-detail'),
    path('<uuid:pk>/cancel/', views.BookingCancelView.as_view(), name='booking-cancel'),
]
