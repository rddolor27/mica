use std::path::Path;
use std::{env, fs, ptr, slice};

use windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
use windows::Win32::Storage::Compression::{
    COMPRESS_ALGORITHM_LZMS, COMPRESSOR_HANDLE, CloseCompressor, CloseDecompressor, Compress,
    CreateCompressor, CreateDecompressor, DECOMPRESSOR_HANDLE, Decompress,
};
use windows::Win32::System::LibraryLoader::{
    BeginUpdateResourceW, EndUpdateResourceW, FindResourceW, LoadResource, LockResource,
    SizeofResource, UpdateResourceW,
};
use windows::core::{Error, HSTRING, PCWSTR, w};

use crate::program_files::{describe_problem, is_inside};

const RESOURCE_TYPE: PCWSTR = w!("MICA");
const RESOURCE_NAME: PCWSTR = w!("FILES");

pub struct PackedFile<'a> {
    pub name: &'a str,
    pub bytes: &'a [u8],
}

pub fn add_to_program(folder: &Path, setup_file: &Path) -> Result<(), String> {
    let mut packed = Vec::new();
    append_folder(&mut packed, folder, "")?;
    let compressed = compress(&packed).map_err(|error| format!("Packing failed: {error}"))?;
    env::current_exe()
        .and_then(|program| fs::copy(program, setup_file))
        .map_err(|error| describe_problem("write", setup_file, &error))?;
    write_resource(setup_file, &compressed)
        .map_err(|error| describe_problem("write", setup_file, &error))
}

pub fn read_own() -> Result<Option<Vec<u8>>, String> {
    read_resource()
        .map(|compressed| {
            decompress(compressed).map_err(|error| {
                format!("This setup file is damaged. Get it again.\n\nWindows says: {error}")
            })
        })
        .transpose()
}

pub fn list_files(packed: &[u8]) -> Result<Vec<PackedFile<'_>>, String> {
    let mut files = Vec::new();
    let mut rest = packed;
    while !rest.is_empty() {
        let file = take_file(&mut rest).filter(|file| is_inside(file.name));
        files.push(file.ok_or("This setup file is damaged. Get it again.")?);
    }
    Ok(files)
}

fn take_file<'a>(rest: &mut &'a [u8]) -> Option<PackedFile<'a>> {
    let name = str::from_utf8(take_part(rest)?).ok()?;
    let bytes = take_part(rest)?;
    Some(PackedFile { name, bytes })
}

fn take_part<'a>(rest: &mut &'a [u8]) -> Option<&'a [u8]> {
    let (length, after_length) = rest.split_first_chunk::<8>()?;
    let length = usize::try_from(u64::from_le_bytes(*length)).ok()?;
    let (part, after_part) = after_length.split_at_checked(length)?;
    *rest = after_part;
    Some(part)
}

fn append_part(packed: &mut Vec<u8>, part: &[u8]) {
    packed.extend((part.len() as u64).to_le_bytes());
    packed.extend(part);
}

fn append_folder(packed: &mut Vec<u8>, folder: &Path, prefix: &str) -> Result<(), String> {
    let explain = |error| describe_problem("read", folder, &error);
    for entry in fs::read_dir(folder).map_err(explain)? {
        let path = entry.map_err(explain)?.path();
        let name = path.file_name().and_then(|name| name.to_str());
        let name = name.ok_or(format!(
            "{} has a name that can't be packed",
            path.display()
        ))?;
        if path.is_dir() {
            append_folder(packed, &path, &format!("{prefix}{name}/"))?;
        } else {
            let bytes = fs::read(&path).map_err(|error| describe_problem("read", &path, &error))?;
            append_part(packed, format!("{prefix}{name}").as_bytes());
            append_part(packed, &bytes);
        }
    }
    Ok(())
}

fn compress(plain: &[u8]) -> Result<Vec<u8>, Error> {
    let mut compressor = COMPRESSOR_HANDLE::default();
    unsafe {
        CreateCompressor(COMPRESS_ALGORITHM_LZMS, None, &mut compressor)?;
        let compressed = fill_buffer(|buffer, size, needed| {
            let input = Some(plain.as_ptr().cast());
            Compress(compressor, input, plain.len(), buffer, size, needed)
        });
        CloseCompressor(compressor)?;
        compressed
    }
}

fn decompress(compressed: &[u8]) -> Result<Vec<u8>, Error> {
    let mut decompressor = DECOMPRESSOR_HANDLE::default();
    unsafe {
        CreateDecompressor(COMPRESS_ALGORITHM_LZMS, None, &mut decompressor)?;
        let plain = fill_buffer(|buffer, size, needed| {
            let input = Some(compressed.as_ptr().cast());
            let length = compressed.len();
            Decompress(decompressor, input, length, buffer, size, Some(needed))
        });
        CloseDecompressor(decompressor)?;
        plain
    }
}

fn fill_buffer(
    mut convert: impl FnMut(Option<*mut core::ffi::c_void>, usize, *mut usize) -> Result<(), Error>,
) -> Result<Vec<u8>, Error> {
    let mut size = 0;
    match convert(None, 0, &mut size) {
        Err(error) if error.code() == ERROR_INSUFFICIENT_BUFFER.to_hresult() => {}
        result => return result.map(|()| Vec::new()),
    }
    let mut buffer = vec![0; size];
    convert(Some(buffer.as_mut_ptr().cast()), buffer.len(), &mut size)?;
    buffer.truncate(size);
    Ok(buffer)
}

fn write_resource(program: &Path, bytes: &[u8]) -> Result<(), Error> {
    unsafe {
        let update = BeginUpdateResourceW(&HSTRING::from(program), false)?;
        let size = u32::try_from(bytes.len()).expect("the packed files are smaller than 4 GB");
        let data = Some(bytes.as_ptr().cast());
        UpdateResourceW(update, RESOURCE_TYPE, RESOURCE_NAME, 0, data, size)?;
        EndUpdateResourceW(update, false)
    }
}

fn read_resource() -> Option<&'static [u8]> {
    unsafe {
        let place = FindResourceW(None, RESOURCE_NAME, RESOURCE_TYPE);
        if place.is_invalid() {
            return None;
        }
        let start = LockResource(LoadResource(None, place).ok()?);
        (!ptr::eq(start, ptr::null()))
            .then(|| slice::from_raw_parts(start.cast(), SizeofResource(None, place) as usize))
    }
}
