from rest_framework import serializers

from .models import Document, DocumentCategory


class DocumentSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.display_name", read_only=True)

    class Meta:
        model = Document
        fields = (
            "id",
            "client",
            "client_name",
            "company",
            "folder",
            "category",
            "filename",
            "content_type",
            "size",
            "sha256",
            "version",
            "visibility",
            "malware_scanned",
            "created_at",
        )
        read_only_fields = fields


class UploadSerializer(serializers.Serializer):
    client = serializers.UUIDField()
    file = serializers.FileField()
    category = serializers.ChoiceField(
        choices=DocumentCategory.choices, default=DocumentCategory.GENERAL
    )
    folder = serializers.CharField(required=False, allow_blank=True, max_length=120)
    visibility = serializers.ChoiceField(
        choices=Document.Visibility.choices, default=Document.Visibility.CLIENT
    )


class DocumentVersionSerializer(serializers.Serializer):
    file = serializers.FileField()
