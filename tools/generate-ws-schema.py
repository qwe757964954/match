"""Regenerate the typed wire schema. Requires protoc and Python protobuf."""
import subprocess
from tempfile import TemporaryDirectory
from pathlib import Path

from google.protobuf.descriptor_pb2 import FileDescriptorSet, FieldDescriptorProto as Field

ROOT = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as temp:
    output = Path(temp) / 'schema.pb'
    subprocess.run([
        'protoc', '-I', 'protocol', f'--descriptor_set_out={output}', 'hero_camp_v1.proto',
    ], cwd=ROOT, check=True)
    descriptor = FileDescriptorSet.FromString(output.read_bytes()).file[0]
kinds = {
    Field.TYPE_UINT32: ('uint32', 'number'),
    Field.TYPE_UINT64: ('uint64', 'UInt64'),
    Field.TYPE_BOOL: ('bool', 'boolean'),
    Field.TYPE_STRING: ('string', 'string'),
    Field.TYPE_MESSAGE: ('message', None),
    Field.TYPE_ENUM: ('uint32', None),
}
lines = [
    '// Generated from protocol/hero_camp_v1.proto by tools/generate-ws-schema.py.',
    'export interface UInt64 { high: number; low: number }',
    "export type WireKind = 'uint32' | 'uint64' | 'bool' | 'string' | 'message';",
    'export type WireField = readonly [name: string, kind: WireKind, target?: string, repeated?: boolean];',
]
for enum in descriptor.enum_type:
    lines += ['', f'export enum {enum.name} {{']
    lines.extend(f'  {value.name} = {value.number},' for value in enum.value)
    lines.append('}')
for msg in descriptor.message_type:
    if not msg.field:
        lines += ['', f'export type {msg.name} = Record<string, never>;']
        continue
    lines += ['', f'export interface {msg.name} {{']
    for field in msg.field:
        type_name = kinds[field.type][1] or field.type_name.split('.')[-1]
        if field.label == Field.LABEL_REPEATED:
            type_name += '[]'
        lines.append(f'  {field.name}?: {type_name};')
    lines.append('}')
lines += ['', 'export const wireSchema: Record<string, Record<number, WireField>> = {']
for msg in descriptor.message_type:
    lines.append(f'  {msg.name}: {{')
    for field in msg.field:
        kind = kinds[field.type][0]
        items = [repr(field.name), repr(kind)]
        if kind == 'message':
            items.append(repr(field.type_name.split('.')[-1]))
        if field.label == Field.LABEL_REPEATED:
            items.extend(['undefined', 'true'])
        lines.append(f"    {field.number}: [{', '.join(items)}],")
    lines.append('  },')
lines.append('};')
(ROOT / 'assets/scripts/platform/WsSchema.ts').write_text('\n'.join(lines) + '\n')
