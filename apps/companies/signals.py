"""
companies/signals.py
=====================
Auto-creates Seat records when a new Bus is saved.
This ensures every bus has a pre-defined seat map before trips are scheduled.

Frontend note: GET /api/v1/companies/buses/{id}/seats/ returns the full seat map.
"""

import logging
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Bus, Seat

logger = logging.getLogger('apps.companies')


@receiver(post_save, sender=Bus)
def create_seats_for_bus(sender, instance, created, **kwargs):
    """
    On Bus creation, generate Seat records.

    Layout logic:
      - Single deck: seats 1 to total_seats, labeled "1".."N"
      - Double deck: lower = 1..half, upper = (half+1)..total, labeled "L1".."LN", "U1".."UN"
    """
    if not created:
        return  # Only on initial creation

    with transaction.atomic():
        seats = []
        total = instance.total_seats

        if instance.has_upper_deck:
            lower_count = total // 2
            upper_count = total - lower_count

            for i in range(1, lower_count + 1):
                seats.append(Seat(
                    bus=instance,
                    seat_number=f'L{i}',
                    position=i,
                    deck=Seat.DeckType.LOWER,
                    is_window=(i % 4 in [1, 0]),  # Window seats every 4
                ))
            for i in range(1, upper_count + 1):
                seats.append(Seat(
                    bus=instance,
                    seat_number=f'U{i}',
                    position=lower_count + i,
                    deck=Seat.DeckType.UPPER,
                    is_window=(i % 4 in [1, 0]),
                ))
        else:
            for i in range(1, total + 1):
                seats.append(Seat(
                    bus=instance,
                    seat_number=str(i),
                    position=i,
                    deck=Seat.DeckType.LOWER,
                    is_window=(i % 4 in [1, 0]),
                ))

        Seat.objects.bulk_create(seats)
        logger.info(f'Created {len(seats)} seats for bus {instance.registration}')
