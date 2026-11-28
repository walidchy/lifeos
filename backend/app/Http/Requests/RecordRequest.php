<?php

namespace App\Http\Requests;

use App\Services\Records;
use App\Support\Resources;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class RecordRequest extends FormRequest
{
    public function authorize(Records $records): bool
    {
        $id = $this->route('id');
        if ($id !== null) {
            $record = $records->query($this->route('resource'), $this->user()->id)->findOrFail($id);
            Gate::authorize('update', $record);
        }

        return $this->user() !== null;
    }

    public function rules(): array
    {
        $resource = $this->route('resource');
        abort_unless(isset(Resources::MAP[$resource]), 404);

        return Resources::rules($resource, $this->user()->id, $this->route('id'));
    }
}
