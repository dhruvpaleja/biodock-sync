"""Unofficial client and folder sync for the Biodock public API."""
from .client import BiodockError, Client

__all__ = ["Client", "BiodockError"]
