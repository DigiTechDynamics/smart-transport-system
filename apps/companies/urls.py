from django.urls import path
from . import views

urlpatterns = [
    # Public company listing
    path('',                            views.CompanyListView.as_view(),            name='company-list-public'),

    # Admin: manage companies (SuperAdmin)
    path('manage/',                     views.CompanyAdminListCreateView.as_view(), name='company-admin-list'),
    path('manage/<uuid:pk>/',           views.CompanyDetailView.as_view(),          name='company-detail'),

    # Bus management (scoped to company)
    path('<uuid:company_id>/buses/',    views.BusListCreateView.as_view(),          name='bus-list'),
    path('buses/',                      views.BusListCreateView.as_view(),          name='bus-list-mine'),
    path('buses/<uuid:pk>/',            views.BusDetailView.as_view(),             name='bus-detail'),
    path('buses/<uuid:bus_id>/seats/',  views.SeatListView.as_view(),              name='seat-list'),
]
