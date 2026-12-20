"""Use the SDK package reader from the release wheel or a newer source build."""
from importlib.util import find_spec

if find_spec("simplecadapi.exporter") and find_spec("simplecadapi.exporter.package_units"):
    from simplecadapi.exporter.package_units import ProductPackageInput, read_product_package_translation_units
else:
    from simplecadapi.translator.package_units import ProductPackageInput, read_product_package_translation_units

__all__ = ["ProductPackageInput", "read_product_package_translation_units"]
