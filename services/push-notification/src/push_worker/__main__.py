"""Entry point: python -m push_worker"""
import asyncio

from push_worker.worker import main

asyncio.run(main())
