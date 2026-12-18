from pydantic import BaseModel, Field

class OrderItemIn(BaseModel):
    product_id: str = Field(min_length=1, max_length=100)
    design_no: str = ""
    item_name: str = "Jewellery design"
    photo: str = ""
    quantity: int = Field(ge=1, le=50)

class OrderCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    phone: str = Field(min_length=7, max_length=32)
    address: str = Field(min_length=8, max_length=1000)
    items: list[OrderItemIn] = Field(min_length=1)
