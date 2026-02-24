from django.urls import path
from . import views

urlpatterns = [
    path('revenue/',    views.RevenueReportView.as_view(),  name='report-revenue'),
    path('occupancy/',  views.OccupancyReportView.as_view(), name='report-occupancy'),
    path('bookings/',   views.BookingStatsView.as_view(),   name='report-bookings'),
    path('routes/top/', views.TopRoutesView.as_view(),      name='report-top-routes'),
]
