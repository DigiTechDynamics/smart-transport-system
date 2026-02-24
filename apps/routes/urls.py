from django.urls import path
from . import views

urlpatterns = [
    path('',                                     views.RouteListCreateView.as_view(),     name='route-list'),
    path('<uuid:pk>/',                           views.RouteDetailView.as_view(),          name='route-detail'),
    path('trips/',                               views.TripListCreateView.as_view(),       name='trip-list'),
    path('trips/<uuid:pk>/',                     views.TripDetailView.as_view(),           name='trip-detail'),
    path('trips/<uuid:trip_id>/seats/',          views.TripSeatAvailabilityView.as_view(), name='trip-seats'),
]
