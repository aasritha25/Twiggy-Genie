"""Restaurant and Dish ORM models."""

from sqlalchemy import Boolean, Column, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(String(16), primary_key=True)  # e.g. R001
    name = Column(String(200), nullable=False, index=True)
    city = Column(String(64), nullable=False, index=True)
    cuisine = Column(String(64), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    rating = Column(Float, nullable=False, default=4.0)
    open_hours = Column(String(32), nullable=False, default="10:00-23:00")
    is_open = Column(Boolean, nullable=False, default=True)
    price_band = Column(Integer, nullable=False, default=2)
    data_source = Column(String(24), nullable=False, default="official", index=True)

    dishes = relationship("Dish", back_populates="restaurant", cascade="all, delete-orphan")


class Dish(Base):
    __tablename__ = "dishes"

    id = Column(String(16), primary_key=True)  # e.g. D0001
    restaurant_id = Column(String(16), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False, index=True)
    veg_type = Column(String(16), nullable=False, index=True)  # veg, egg, nonveg
    jain_friendly = Column(Boolean, nullable=False, default=False, index=True)
    spice_level = Column(Integer, nullable=False, default=2)
    allergens = Column(JSON, nullable=True)  # list of strings; null treated conservatively
    price_paise = Column(Integer, nullable=False)
    prep_minutes = Column(Integer, nullable=False, default=15)
    rating = Column(Float, nullable=False, default=4.0)
    data_source = Column(String(24), nullable=False, default="official", index=True)

    restaurant = relationship("Restaurant", back_populates="dishes")
