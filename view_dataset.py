import pyarrow.parquet as pq

file_path = "/Users/adhishdevasar/Desktop/MAJOR/test-2.parquet"

parquet_file = pq.ParquetFile(file_path)

print("Total rows:", parquet_file.metadata.num_rows)
print("Total columns:", parquet_file.metadata.num_columns)

print("\nColumns:")
print(parquet_file.schema.names)

batch = next(parquet_file.iter_batches(batch_size=100))

df = batch.to_pandas()

print("\nFirst 10 rows:")
print(df.head(10))