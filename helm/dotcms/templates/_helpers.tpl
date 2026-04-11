{{/*
Secret name — returns existingSecret if set, otherwise generates release-scoped name.
*/}}
{{- define "dotcms.secretName" -}}
{{- if .Values.secrets.existingSecret }}
{{- .Values.secrets.existingSecret }}
{{- else }}
{{- .Release.Name }}-secrets
{{- end }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "dotcms.labels" -}}
app: {{ .Chart.Name }}
release: {{ .Release.Name }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "dotcms.selectorLabels" -}}
app: {{ .Chart.Name }}
release: {{ .Release.Name }}
{{- end }}
