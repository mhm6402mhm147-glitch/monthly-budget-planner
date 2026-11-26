import flet as ft

from src.app import main

if __name__ == "__main__":
    ft.run(main, assets_dir="assets", no_cdn=True)
