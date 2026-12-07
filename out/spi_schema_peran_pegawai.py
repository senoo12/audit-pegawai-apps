"""Tambah kolom permanen Pegawai SPI: email/UPN login + lookup Peran aplikasi.

Sumber: Web API metadata operations sample (Microsoft Learn):
https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/web-api-metadata-operations-sample
https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/create-update-entity-relationships-using-web-api
https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/reference/publishallxml
"""
from __future__ import annotations

import sys

from dv_client import Dataverse, show

dv = Dataverse()


def label(text: str) -> dict:
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.Label",
        "LocalizedLabels": [
            {
                "@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel",
                "Label": text,
                "LanguageCode": 1033,
            }
        ],
        "UserLocalizedLabel": {
            "@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel",
            "Label": text,
            "LanguageCode": 1033,
        },
    }


REQUIRED = {
    "Value": "None",
    "CanBeChanged": True,
    "ManagedPropertyLogicalName": "canmodifyrequirementlevelsettings",
}

EMAIL_LOGICAL = "asdp_spi_email_login"
PERAN_LOGICAL = "asdp_spi_peran_aplikasi"
RELASI = "asdp_spi_peran_asdp_spi_pegawai_aplikasi"

status, payload = dv.get(
    "EntityDefinitions(LogicalName='asdp_spi_pegawai')/Attributes?$select=LogicalName"
)
if status != 200:
    show("baca atribut Pegawai gagal", status, payload)
    sys.exit(1)
ada = {row["LogicalName"] for row in payload.get("value", [])}

if EMAIL_LOGICAL not in ada:
    body = {
        "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
        "AttributeType": "String",
        "AttributeTypeName": {"Value": "StringType"},
        "SchemaName": "asdp_spi_Email_Login",
        "DisplayName": label("Email login"),
        "Description": label("Email/UPN pengguna Power Apps; diisi manual, bukan dari seed."),
        "MaxLength": 256,
        "RequiredLevel": REQUIRED,
    }
    show(
        "buat asdp_spi_email_login",
        *dv.post(
            "EntityDefinitions(LogicalName='asdp_spi_pegawai')/Attributes",
            body,
            headers={"Consistency": "Strong"},
        )[::1],
    )
else:
    print("buat asdp_spi_email_login: sudah ada")

if PERAN_LOGICAL not in ada:
    body = {
        "@odata.type": "Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata",
        "SchemaName": RELASI,
        "ReferencedAttribute": "asdp_spi_peranid",
        "ReferencedEntity": "asdp_spi_peran",
        "ReferencingEntity": "asdp_spi_pegawai",
        "AssociatedMenuConfiguration": {
            "Behavior": "UseCollectionName",
            "Group": "Details",
            "Label": label("Pegawai"),
            "Order": 10000,
        },
        "CascadeConfiguration": {
            "Assign": "NoCascade",
            "Delete": "RemoveLink",
            "Merge": "NoCascade",
            "Reparent": "NoCascade",
            "Share": "NoCascade",
            "Unshare": "NoCascade",
        },
        "Lookup": {
            "@odata.type": "Microsoft.Dynamics.CRM.LookupAttributeMetadata",
            "AttributeType": "Lookup",
            "AttributeTypeName": {"Value": "LookupType"},
            "SchemaName": "asdp_spi_Peran_Aplikasi",
            "DisplayName": label("Peran aplikasi"),
            "Description": label("Peran SPI pengguna untuk halaman Beranda dan turunannya."),
            "RequiredLevel": REQUIRED,
        },
    }
    show(
        "buat asdp_spi_peran_aplikasi",
        *dv.post(
            "RelationshipDefinitions",
            body,
            headers={"Consistency": "Strong"},
        )[::1],
    )
else:
    print("buat asdp_spi_peran_aplikasi: sudah ada")

show("publish customizations", *dv.post("PublishAllXml", {})[::1])
