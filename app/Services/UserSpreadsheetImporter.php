<?php

namespace App\Services;

use App\Enums\Gender;
use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use ZipArchive;

class UserSpreadsheetImporter
{
    /**
     * @return array{created: int, updated: int, skipped: int}
     */
    public function import(UploadedFile $file): array
    {
        $ext = strtolower($file->getClientOriginalExtension());
        $rows = $ext === 'xlsx'
            ? $this->parseXlsx($file->getRealPath())
            : $this->parseCsv($file->getRealPath());

        if ($rows === []) {
            return ['created' => 0, 'updated' => 0, 'skipped' => 0];
        }

        $firstRow = array_map(fn ($v) => strtolower(trim((string) $v)), $rows[0]);
        $hasHeader = in_array('username', $firstRow, true) || in_array('nama', $firstRow, true) || in_array('name', $firstRow, true);

        $colMap = $hasHeader ? $this->buildColumnMap($firstRow) : [
            'name' => 0,
            'username' => 1,
            'gender' => 2,
            'role' => 3,
            'status' => 4,
        ];

        $dataRows = $hasHeader ? array_slice($rows, 1) : $rows;
        $created = 0;
        $updated = 0;
        $skipped = 0;

        foreach ($dataRows as $row) {
            $usernameRaw = (string) ($row[$colMap['username']] ?? '');
            $username = strtolower(preg_replace('/[^a-zA-Z0-9_.-]/', '', trim($usernameRaw)) ?? '');
            $name = trim((string) ($row[$colMap['name']] ?? ''));

            if ($username === '' || $name === '') {
                $skipped++;

                continue;
            }

            $gender = Gender::fromInput((string) ($row[$colMap['gender']] ?? 'L'));
            $role = $this->parseRole((string) ($row[$colMap['role']] ?? 'siswa'));
            $isActive = $this->parseStatus((string) ($row[$colMap['status']] ?? 'aktif'));

            $existing = User::query()->where('username', $username)->first();
            if ($existing) {
                $existing->update([
                    'name' => $name,
                    'gender' => $gender,
                    'role' => $role,
                    'is_active' => $isActive,
                ]);
                $updated++;
            } else {
                User::query()->create([
                    'name' => $name,
                    'username' => $username,
                    'gender' => $gender,
                    'password' => Hash::make($username),
                    'role' => $role,
                    'is_active' => $isActive,
                    'avatar_color' => $this->defaultColor($role, $gender),
                ]);
                $created++;
            }
        }

        return compact('created', 'updated', 'skipped');
    }

    /**
     * @param  list<string>  $header
     * @return array<string, int>
     */
    private function buildColumnMap(array $header): array
    {
        $map = ['name' => 0, 'username' => 1, 'gender' => 2, 'role' => 3, 'status' => 4];

        foreach ($header as $idx => $col) {
            if (in_array($col, ['nama', 'name', 'nama_lengkap'], true)) {
                $map['name'] = $idx;
            } elseif (in_array($col, ['username', 'user', 'nis', 'nisn'], true)) {
                $map['username'] = $idx;
            } elseif (in_array($col, ['jenis_kelamin', 'jk', 'gender', 'kelamin'], true)) {
                $map['gender'] = $idx;
            } elseif (in_array($col, ['role', 'peran'], true)) {
                $map['role'] = $idx;
            } elseif (in_array($col, ['status', 'aktif', 'is_active'], true)) {
                $map['status'] = $idx;
            }
        }

        return $map;
    }

    private function parseRole(string $value): UserRole
    {
        return match (strtolower(trim($value))) {
            'admin' => UserRole::Admin,
            'guru', 'teacher' => UserRole::Guru,
            default => UserRole::Siswa,
        };
    }

    private function parseStatus(string $value): bool
    {
        $norm = strtolower(trim($value));
        if ($norm === '') {
            return true;
        }

        return ! in_array($norm, ['0', 'false', 'tidak', 'nonaktif', 'inactive', 'no'], true);
    }

    private function defaultColor(UserRole $role, Gender $gender): string
    {
        if ($role === UserRole::Guru) {
            return '#021A54';
        }
        if ($role === UserRole::Admin) {
            return '#09090B';
        }

        return $gender === Gender::Female ? '#FF85BB' : '#3B82F6';
    }

    /**
     * @return list<list<string>>
     */
    private function parseCsv(string $path): array
    {
        $handle = fopen($path, 'rb');
        if (! $handle) {
            return [];
        }

        $firstLine = fgets($handle);
        rewind($handle);
        $delimiter = ($firstLine !== false && substr_count($firstLine, ';') > substr_count($firstLine, ',')) ? ';' : ',';

        $rows = [];
        while (($data = fgetcsv($handle, 0, $delimiter)) !== false) {
            if ($data === [null] || $data === []) {
                continue;
            }
            if (isset($data[0])) {
                $data[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $data[0]) ?? (string) $data[0];
            }
            $rows[] = array_map(fn ($v) => (string) $v, $data);
        }
        fclose($handle);

        return $rows;
    }

    /**
     * @return list<list<string>>
     */
    private function parseXlsx(string $path): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            return [];
        }

        $sharedStrings = [];
        $sharedXml = $zip->getFromName('xl/sharedStrings.xml');
        if ($sharedXml !== false) {
            $sx = @simplexml_load_string($sharedXml);
            if ($sx !== false) {
                foreach ($sx->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string) $si->t;
                    } else {
                        $text = '';
                        foreach ($si->r as $run) {
                            $text .= (string) $run->t;
                        }
                        $sharedStrings[] = $text;
                    }
                }
            }
        }

        $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
        $zip->close();

        if ($sheetXml === false) {
            return [];
        }

        $sx = @simplexml_load_string($sheetXml);
        if ($sx === false || ! isset($sx->sheetData->row)) {
            return [];
        }

        $rows = [];
        foreach ($sx->sheetData->row as $row) {
            $parsedRow = [];
            foreach ($row->c as $cell) {
                $ref = (string) $cell['r'];
                $colLetters = preg_replace('/\d+/', '', $ref) ?: 'A';
                $colIndex = $this->colLettersToIndex($colLetters);
                $type = (string) $cell['t'];

                if ($type === 's') {
                    $val = $sharedStrings[(int) $cell->v] ?? '';
                } elseif ($type === 'inlineStr') {
                    $val = (string) ($cell->is->t ?? '');
                } else {
                    $val = (string) ($cell->v ?? '');
                }

                $parsedRow[$colIndex] = $val;
            }

            if ($parsedRow !== []) {
                $maxCol = max(array_keys($parsedRow));
                $filled = [];
                for ($i = 0; $i <= $maxCol; $i++) {
                    $filled[] = $parsedRow[$i] ?? '';
                }
                $rows[] = $filled;
            }
        }

        return $rows;
    }

    private function colLettersToIndex(string $letters): int
    {
        $index = 0;
        $letters = strtoupper($letters);
        $len = strlen($letters);
        for ($i = 0; $i < $len; $i++) {
            $index = $index * 26 + (ord($letters[$i]) - ord('A') + 1);
        }

        return max(0, $index - 1);
    }
}
