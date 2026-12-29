"""CI-only static path server with HTTP byte ranges; contains no application API."""
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
app=FastAPI(openapi_url=None,docs_url=None,redoc_url=None)
app.mount("/wayloom",StaticFiles(directory="dist",html=True),name="pages")
