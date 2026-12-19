use napi::{Error, Result};
use napi_derive::napi;

const MAX_CSV_INPUT_BYTES: usize = 50 * 1024 * 1024;
const MAX_CSV_OUTPUT_BYTES: usize = 100 * 1024 * 1024;
const MAX_CSV_CELLS: usize = 250_000;

fn invalid(message: &str) -> Error {
    Error::from_reason(message.to_owned())
}

fn needs_formula_escape(value: &str) -> bool {
    let bytes = value.as_bytes();
    match bytes.first() {
        Some(b'=') | Some(b'+') | Some(b'@') | Some(b'\t') | Some(b'\r') => true,
        Some(b'-') => !matches!(bytes.get(1), Some(b'0'..=b'9') | Some(b'.')),
        _ => false,
    }
}

fn append_cell(output: &mut String, value: &str) -> Result<()> {
    let mut safe = String::with_capacity(value.len() + 1);
    if needs_formula_escape(value) {
        safe.push('\'');
    }
    safe.push_str(value);

    let quoted = safe
        .chars()
        .any(|character| matches!(character, ',' | '"' | '\r' | '\n'));

    if quoted {
        output.push('"');
        for character in safe.chars() {
            if character == '"' {
                output.push_str("\"\"");
            } else {
                output.push(character);
            }
        }
        output.push('"');
    } else {
        output.push_str(&safe);
    }

    if output.len() > MAX_CSV_OUTPUT_BYTES {
        return Err(invalid(
            "The exported response CSV exceeds the 100 MiB output limit.",
        ));
    }
    Ok(())
}

fn encode_csv_rows(rows: &[Vec<String>]) -> Result<String> {
    let mut cell_count = 0usize;
    let mut input_bytes = 0usize;

    for row in rows {
        cell_count = cell_count.saturating_add(row.len());
        if cell_count > MAX_CSV_CELLS {
            return Err(invalid(
                "The exported response table exceeds the 250,000-cell limit.",
            ));
        }
        for value in row {
            input_bytes = input_bytes.saturating_add(value.len());
            if input_bytes > MAX_CSV_INPUT_BYTES {
                return Err(invalid(
                    "The response table exceeds the 50 MiB input limit.",
                ));
            }
        }
    }

    let mut output = String::with_capacity(input_bytes.min(MAX_CSV_OUTPUT_BYTES));
    for (row_index, row) in rows.iter().enumerate() {
        if row_index > 0 {
            output.push_str("\r\n");
        }
        for (column_index, value) in row.iter().enumerate() {
            if column_index > 0 {
                output.push(',');
            }
            append_cell(&mut output, value)?;
        }
    }
    Ok(output)
}

#[napi(js_name = "engineInfo")]
pub fn engine_info() -> String {
    format!(
        "Brightdesk Forms Rust CSV Engine {}",
        env!("CARGO_PKG_VERSION")
    )
}

#[napi(js_name = "encodeCsv")]
pub fn encode_csv(rows: Vec<Vec<String>>) -> Result<String> {
    encode_csv_rows(&rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_quotes_commas_newlines_and_unicode() {
        let csv = encode_csv_rows(&[
            vec!["Name".to_owned(), "Note".to_owned()],
            vec!["Zoë".to_owned(), "hello, \"world\"\r\nagain".to_owned()],
        ])
        .unwrap();
        assert_eq!(
            csv,
            "Name,Note\r\nZoë,\"hello, \"\"world\"\"\r\nagain\""
        );
    }

    #[test]
    fn protects_spreadsheet_formula_cells_like_the_javascript_exporter() {
        let csv = encode_csv_rows(&[vec![
            "=SUM(A1:A2)".to_owned(),
            "+cmd".to_owned(),
            "@unsafe".to_owned(),
            "-name".to_owned(),
            "-12.5".to_owned(),
            "-.5".to_owned(),
            "safe".to_owned(),
        ]])
        .unwrap();
        assert_eq!(csv, "'=SUM(A1:A2),'+cmd,'@unsafe,'-name,-12.5,-.5,safe");
    }

    #[test]
    fn preserves_empty_rows_and_cells() {
        let csv = encode_csv_rows(&[
            vec!["".to_owned(), "".to_owned()],
            vec![],
            vec!["end".to_owned()],
        ])
        .unwrap();
        assert_eq!(csv, ",\r\n\r\nend");
        assert_eq!(encode_csv_rows(&[]).unwrap(), "");
    }

    #[test]
    fn enforces_cell_and_input_limits() {
        let too_many_cells = vec![vec!["x".to_owned(); MAX_CSV_CELLS + 1]];
        assert!(encode_csv_rows(&too_many_cells)
            .unwrap_err()
            .reason
            .contains("250,000-cell limit"));

        let too_many_bytes = vec![vec!["x".repeat(MAX_CSV_INPUT_BYTES + 1)]];
        assert!(encode_csv_rows(&too_many_bytes)
            .unwrap_err()
            .reason
            .contains("50 MiB input limit"));
    }
}
